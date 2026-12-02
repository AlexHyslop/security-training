import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  assignments,
  campaignEvents,
  campaignRecipients,
  campaigns,
  courses,
  enrolments,
  learners,
  phishingTemplates,
  tenants,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { appBaseURL } from "@/lib/base-url";
import { escapeHtml } from "@/lib/email";
import { looksLikeScanner } from "@/lib/scanner";
import { sendSimulation, simulationMailConfigured } from "@/lib/simulation-mail";
import { type Actor, inSubtree, type Tx, withTenant } from "@/lib/tenancy";
import { trainingLicenceActive } from "@/lib/training";
import { UserError } from "@/lib/validation";

/**
 * Phishing simulation, app side.
 *
 * - Admin functions run through withTenant() and re-check the customer is beneath.
 * - Tracking (/p/<token>) runs before anyone signs in: the token is the credential,
 *   only its SHA-256 hash is stored, and each function touches that one recipient.
 * - A click only counts when a real browser confirms it with an interaction; visits
 *   from mail scanners are counted separately and never trigger follow-up training.
 * - Nothing typed into a practice sign-in form is ever sent to us or stored.
 */

const MAX_SEND_PER_CALL = 200;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function requireCustomer(tx: Tx, actor: Actor, customerId: string) {
  const [row] = await tx
    .select({ id: tenants.id, name: tenants.name })
    .from(tenants)
    .where(and(eq(tenants.id, customerId), eq(tenants.level, "customer"), inSubtree(tenants.id, actor.tenantId)))
    .limit(1);
  if (!row) throw new UserError("That customer was not found.");
  return row;
}

/* ---------- templates ---------- */

export async function listTemplates(actor: Actor) {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: phishingTemplates.id,
        name: phishingTemplates.name,
        difficulty: phishingTemplates.difficulty,
        senderName: phishingTemplates.senderName,
        senderLocal: phishingTemplates.senderLocal,
        subject: phishingTemplates.subject,
        body: phishingTemplates.body,
        landing: phishingTemplates.landing,
        lesson: phishingTemplates.lesson,
        ownerName: tenants.name,
        ownerTenantId: phishingTemplates.ownerTenantId,
      })
      .from(phishingTemplates)
      .innerJoin(tenants, eq(tenants.id, phishingTemplates.ownerTenantId))
      .orderBy(asc(phishingTemplates.difficulty), asc(phishingTemplates.name)),
  );
}

/* ---------- campaigns ---------- */

export type CampaignRow = {
  id: string;
  name: string;
  template: string;
  status: (typeof campaigns.$inferSelect)["status"];
  sendOn: string;
  department: string | null;
  sent: number;
  clicked: number;
  submitted: number;
  scannerOnly: number;
};

export async function listCampaigns(actor: Actor, customerId: string): Promise<CampaignRow[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        id: campaigns.id,
        name: campaigns.name,
        template: phishingTemplates.name,
        status: campaigns.status,
        sendOn: campaigns.sendOn,
        department: campaigns.department,
        sent: sql<number>`(select count(*)::int from ${campaignRecipients} r where r.campaign_id = ${campaigns.id} and r.sent_at is not null)`,
        clicked: sql<number>`(select count(*)::int from ${campaignRecipients} r where r.campaign_id = ${campaigns.id} and r.clicked_at is not null)`,
        submitted: sql<number>`(select count(*)::int from ${campaignRecipients} r where r.campaign_id = ${campaigns.id} and r.submitted_at is not null)`,
        scannerOnly: sql<number>`(select count(*)::int from ${campaignRecipients} r where r.campaign_id = ${campaigns.id} and r.clicked_at is null and r.scanner_visits > 0)`,
      })
      .from(campaigns)
      .innerJoin(phishingTemplates, eq(phishingTemplates.id, campaigns.templateId))
      .where(eq(campaigns.tenantId, customerId))
      .orderBy(desc(campaigns.sendOn));
  });
}

export async function campaignRecipientsFor(actor: Actor, customerId: string, campaignId: string) {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        name: learners.name,
        email: learners.email,
        department: learners.department,
        sentAt: campaignRecipients.sentAt,
        clickedAt: campaignRecipients.clickedAt,
        submittedAt: campaignRecipients.submittedAt,
        scannerVisits: campaignRecipients.scannerVisits,
      })
      .from(campaignRecipients)
      .innerJoin(learners, eq(learners.id, campaignRecipients.learnerId))
      .where(and(eq(campaignRecipients.campaignId, campaignId), eq(campaignRecipients.tenantId, customerId)))
      .orderBy(asc(learners.name));
  });
}

export async function departmentsFor(actor: Actor, customerId: string): Promise<string[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const rows = await tx
      .selectDistinct({ department: learners.department })
      .from(learners)
      .where(and(eq(learners.tenantId, customerId), eq(learners.status, "active")))
      .orderBy(asc(learners.department));
    return rows.map((r) => r.department).filter(Boolean);
  });
}

export async function createCampaign(
  actor: Actor,
  customerId: string,
  input: { name: string; templateId: string; sendOn: string; department: string | null; followUpCourseId: string | null },
): Promise<string> {
  return withTenant(actor.tenantId, async (tx) => {
    const customer = await requireCustomer(tx, actor, customerId);
    if (!(await trainingLicenceActive(tx, customerId))) {
      throw new UserError("This customer's licence is not active.");
    }
    const [template] = await tx
      .select({ id: phishingTemplates.id, name: phishingTemplates.name })
      .from(phishingTemplates)
      .where(
        and(
          eq(phishingTemplates.id, input.templateId),
          sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${phishingTemplates.ownerTenantId} and a.descendant_id = ${customerId})`,
        ),
      )
      .limit(1);
    if (!template) throw new UserError("That template is not available to this customer.");

    const [row] = await tx
      .insert(campaigns)
      .values({
        tenantId: customerId,
        name: input.name,
        templateId: template.id,
        followUpCourseId: input.followUpCourseId,
        status: "scheduled",
        sendOn: input.sendOn,
        department: input.department,
        createdBy: actor.userId,
      })
      .returning({ id: campaigns.id });
    await recordAudit(tx, actor, customerId, "campaign.created", {
      name: input.name,
      template: template.name,
      sendOn: input.sendOn,
      customer: customer.name,
    });
    return row!.id;
  });
}

export async function cancelCampaign(actor: Actor, customerId: string, campaignId: string): Promise<void> {
  await withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const [row] = await tx
      .update(campaigns)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.tenantId, customerId),
          inArray(campaigns.status, ["draft", "scheduled", "sending"]),
        ),
      )
      .returning({ name: campaigns.name });
    if (!row) throw new UserError("That campaign cannot be cancelled.");
    await recordAudit(tx, actor, customerId, "campaign.cancelled", { name: row.name });
  });
}

/** Fills a template for one person. Text is escaped for the HTML version. */
function renderEmail(body: string, firstName: string, url: string) {
  const text = body.replaceAll("{{first_name}}", firstName).replaceAll("{{link}}", url);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222">${escapeHtml(body)
    .replaceAll("{{first_name}}", escapeHtml(firstName))
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("")
    .replace(/([^<>]*?):\s*\{\{link\}\}/g, (_m, label: string) => `<a href="${escapeHtml(url)}">${label.trim()}</a>`)
    .replaceAll("{{link}}", `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`)}</body></html>`;
  return { text, html };
}

/**
 * Sends the next batch of a campaign: everyone active (in the chosen department) who
 * has not been sent it yet. Works for an admin ("send now") or the daily job.
 */
async function sendBatch(campaignId: string, viaActor: Actor | null): Promise<{ sent: number; remaining: number }> {
  if (!simulationMailConfigured()) {
    throw new UserError("The simulation mail server is not connected yet, so campaigns cannot be sent.");
  }
  const db = getDb();
  const [campaign] = await db
    .select({
      id: campaigns.id,
      tenantId: campaigns.tenantId,
      status: campaigns.status,
      department: campaigns.department,
      senderName: phishingTemplates.senderName,
      senderLocal: phishingTemplates.senderLocal,
      subject: phishingTemplates.subject,
      body: phishingTemplates.body,
    })
    .from(campaigns)
    .innerJoin(phishingTemplates, eq(phishingTemplates.id, campaigns.templateId))
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign || !["scheduled", "sending"].includes(campaign.status)) {
    throw new UserError("That campaign is not waiting to be sent.");
  }
  if (viaActor) {
    // The admin path re-checks the customer is beneath them (the daily job acts for all).
    await withTenant(viaActor.tenantId, (tx) => requireCustomer(tx, viaActor, campaign.tenantId));
  }
  const licensed = await withTenant(campaign.tenantId, (tx) => trainingLicenceActive(tx, campaign.tenantId));
  if (!licensed) throw new UserError("This customer's licence is not active.");

  const pending = await db
    .select({ id: learners.id, name: learners.name, email: learners.email })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, campaign.tenantId),
        eq(learners.status, "active"),
        campaign.department ? eq(learners.department, campaign.department) : sql`true`,
        sql`not exists (select 1 from ${campaignRecipients} r where r.campaign_id = ${campaign.id} and r.learner_id = ${learners.id})`,
      ),
    )
    .limit(MAX_SEND_PER_CALL + 1);

  await db.update(campaigns).set({ status: "sending" }).where(eq(campaigns.id, campaign.id));
  let sent = 0;
  for (const person of pending.slice(0, MAX_SEND_PER_CALL)) {
    const token = randomBytes(32).toString("base64url");
    const [recipient] = await db
      .insert(campaignRecipients)
      .values({ tenantId: campaign.tenantId, campaignId: campaign.id, learnerId: person.id, tokenHash: hashToken(token) })
      .onConflictDoNothing()
      .returning({ id: campaignRecipients.id });
    if (!recipient) continue;
    const firstName = person.name.split(" ")[0] ?? person.name;
    const { text, html } = renderEmail(campaign.body, firstName, `${appBaseURL()}/p/${token}`);
    const ok = await sendSimulation({
      to: person.email,
      fromName: campaign.senderName,
      fromLocal: campaign.senderLocal,
      subject: campaign.subject,
      text,
      html,
      campaignId: campaign.id,
    });
    if (ok) {
      await db.update(campaignRecipients).set({ sentAt: new Date() }).where(eq(campaignRecipients.id, recipient.id));
      sent++;
    }
  }
  const remaining = Math.max(0, pending.length - MAX_SEND_PER_CALL);
  if (remaining === 0) {
    await db.update(campaigns).set({ status: "completed", completedAt: new Date() }).where(eq(campaigns.id, campaign.id));
  }
  if (viaActor) {
    await withTenant(viaActor.tenantId, (tx) =>
      recordAudit(tx, viaActor, campaign.tenantId, "campaign.sent", { campaignId: campaign.id, sent }),
    );
  }
  return { sent, remaining };
}

export async function sendCampaignNow(actor: Actor, customerId: string, campaignId: string) {
  // Make sure the campaign belongs to this customer before anything else.
  await withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const [row] = await tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.tenantId, customerId)))
      .limit(1);
    if (!row) throw new UserError("That campaign was not found.");
  });
  return sendBatch(campaignId, actor);
}

/** Daily job: send campaigns whose day has come. */
export async function sendDueCampaigns(): Promise<number> {
  if (!simulationMailConfigured()) return 0;
  const due = await getDb()
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(inArray(campaigns.status, ["scheduled", "sending"]), sql`${campaigns.sendOn} <= current_date`));
  let sent = 0;
  for (const c of due) {
    try {
      sent += (await sendBatch(c.id, null)).sent;
    } catch (error) {
      console.error("Campaign send failed:", error instanceof Error ? error.message : error);
    }
  }
  return sent;
}

/* ---------- tracking (/p/<token>) ---------- */

async function recipientByToken(rawToken: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) return null;
  const [row] = await getDb()
    .select({
      id: campaignRecipients.id,
      tenantId: campaignRecipients.tenantId,
      learnerId: campaignRecipients.learnerId,
      clickedAt: campaignRecipients.clickedAt,
      campaignId: campaigns.id,
      followUpCourseId: campaigns.followUpCourseId,
      landing: phishingTemplates.landing,
      lesson: phishingTemplates.lesson,
      customerName: tenants.name,
    })
    .from(campaignRecipients)
    .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
    .innerJoin(phishingTemplates, eq(phishingTemplates.id, campaigns.templateId))
    .innerJoin(tenants, eq(tenants.id, campaignRecipients.tenantId))
    .where(eq(campaignRecipients.tokenHash, hashToken(rawToken)))
    .limit(1);
  return row ?? null;
}

/** Any request for the link. Scanners are counted, never treated as a click. */
export async function recordVisit(rawToken: string, userAgent: string | null) {
  const r = await recipientByToken(rawToken);
  if (!r) return null;
  const scanner = looksLikeScanner(userAgent);
  const db = getDb();
  await db.insert(campaignEvents).values({
    tenantId: r.tenantId,
    recipientId: r.id,
    type: "visit",
    isScanner: scanner,
    userAgent: userAgent?.slice(0, 200) ?? null,
  });
  await db
    .update(campaignRecipients)
    .set(
      scanner
        ? { scannerVisits: sql`${campaignRecipients.scannerVisits} + 1` }
        : { visitedAt: sql`coalesce(${campaignRecipients.visitedAt}, now())` },
    )
    .where(eq(campaignRecipients.id, r.id));
  return { landing: r.landing, lesson: r.lesson, customerName: r.customerName };
}

/**
 * A real person interacted with the page. Counts the click once and, if the campaign
 * has a follow-up course, enrols the person in it.
 */
export async function recordClick(rawToken: string, userAgent: string | null): Promise<boolean> {
  const r = await recipientByToken(rawToken);
  if (!r || looksLikeScanner(userAgent)) return false;
  const db = getDb();
  await db.insert(campaignEvents).values({
    tenantId: r.tenantId,
    recipientId: r.id,
    type: "click",
    userAgent: userAgent?.slice(0, 200) ?? null,
  });
  const updated = await db
    .update(campaignRecipients)
    .set({ clickedAt: new Date(), visitedAt: sql`coalesce(${campaignRecipients.visitedAt}, now())` })
    .where(and(eq(campaignRecipients.id, r.id), isNull(campaignRecipients.clickedAt)))
    .returning({ id: campaignRecipients.id });

  if (updated.length > 0 && r.followUpCourseId) {
    await assignFollowUp(r.tenantId, r.learnerId, r.followUpCourseId);
  }
  return true;
}

/** The practice form was used. Only the fact is recorded; the form sends no field values. */
export async function recordSubmit(rawToken: string, userAgent: string | null): Promise<boolean> {
  const r = await recipientByToken(rawToken);
  if (!r || looksLikeScanner(userAgent)) return false;
  const db = getDb();
  await db.insert(campaignEvents).values({ tenantId: r.tenantId, recipientId: r.id, type: "submit" });
  await db
    .update(campaignRecipients)
    .set({ submittedAt: sql`coalesce(${campaignRecipients.submittedAt}, now())` })
    .where(eq(campaignRecipients.id, r.id));
  return true;
}

/** Puts a clicker on the follow-up course (only them, not the whole customer). */
async function assignFollowUp(tenantId: string, learnerId: string, courseId: string) {
  await withTenant(tenantId, async (tx) => {
    let [assignment] = await tx
      .select({ id: assignments.id })
      .from(assignments)
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.courseId, courseId)))
      .limit(1);
    if (!assignment) {
      [assignment] = await tx
        .insert(assignments)
        .values({
          tenantId,
          courseId,
          kind: "follow_up",
          dueOn: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
          createdBy: "phishing-follow-up",
        })
        .returning({ id: assignments.id });
    }
    await tx
      .insert(enrolments)
      .values({ tenantId, assignmentId: assignment!.id, learnerId })
      .onConflictDoNothing();
  });
}

/* ---------- click rate for lists and reports ---------- */

/** Click rate over the last 90 days of sent simulations, per customer beneath the actor. */
export async function clickRates(actor: Actor): Promise<Map<string, number>> {
  const rows = await withTenant(actor.tenantId, (tx) =>
    tx.execute<{ tenant_id: string; rate: number }>(sql`
      select r.tenant_id, round(100.0 * count(*) filter (where r.clicked_at is not null) / count(*))::int as rate
      from ${campaignRecipients} r
      where r.sent_at > now() - interval '90 days'
        and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = r.tenant_id)
      group by r.tenant_id`),
  );
  return new Map(rows.rows.map((r) => [r.tenant_id, r.rate]));
}

/** Courses a customer could use as follow-up training. */
export async function followUpCourses(actor: Actor, customerId: string) {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .where(
        sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${courses.ownerTenantId} and a.descendant_id = ${customerId})`,
      )
      .orderBy(asc(courses.title));
  });
}

import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { learnerLinks, usageSnapshots } from "@/db/schema";
import { appBaseURL } from "@/lib/base-url";
import { resolveAccentFor } from "@/lib/branding";
import { emailConfigured, sendEmails, simpleEmail } from "@/lib/email";
import { hashLinkToken, LINK_LIFETIME_DAYS } from "@/lib/training";

/**
 * Daily system jobs, run by Vercel Cron through /api/cron/daily. These act for every
 * customer at once, so they run as the database owner rather than as a tenant; each
 * query is written to touch only the rows it needs, and the database triggers still
 * stop any row from mixing customers.
 */

const REMINDER_GAP_DAYS = 3;
const REMINDER_WINDOW_DAYS = 3;
const MAX_REMINDERS_PER_RUN = 500;

/** Active people per licensed customer, once per month (the basis of the usage statement). */
export async function snapshotUsage(): Promise<number> {
  const result = await getDb().execute(sql`
    insert into ${usageSnapshots} (tenant_id, product, month, active_users)
    select t.id, 'training', date_trunc('month', current_date)::date,
           (select count(*) from learners l where l.tenant_id = t.id and l.status = 'active')
    from tenants t
    join licences lc on lc.tenant_id = t.id and lc.product = 'training'
    where t.level = 'customer' and t.status = 'active'
      and (lc.state in ('paid', 'nfr') or (lc.state = 'trial' and (lc.ends_on is null or lc.ends_on >= current_date)))
    on conflict (tenant_id, product, month) do nothing`);
  return result.rowCount ?? 0;
}

type Due = {
  enrolment_id: string;
  learner_id: string;
  tenant_id: string;
  name: string;
  email: string;
  course: string;
  due_on: string | null;
  customer: string;
};

/** Reminds people whose course is due within three days or overdue, at most every three days. */
export async function sendReminders(): Promise<number> {
  if (!emailConfigured()) return 0;
  const db = getDb();
  const due = await db.execute<Due>(sql`
    select e.id as enrolment_id, l.id as learner_id, e.tenant_id, l.name, l.email,
           c.title as course, a.due_on::text as due_on, t.name as customer
    from enrolments e
    join learners l on l.id = e.learner_id and l.status = 'active'
    join assignments a on a.id = e.assignment_id
    join courses c on c.id = a.course_id
    join tenants t on t.id = e.tenant_id and t.status = 'active'
    join licences lc on lc.tenant_id = t.id and lc.product = 'training'
    where e.status <> 'completed'
      and a.due_on is not null
      and a.due_on <= current_date + ${REMINDER_WINDOW_DAYS}::int
      and (e.last_reminded_at is null or e.last_reminded_at < now() - make_interval(days => ${REMINDER_GAP_DAYS}::int))
      and (lc.state in ('paid', 'nfr') or (lc.state = 'trial' and (lc.ends_on is null or lc.ends_on >= current_date)))
    order by a.due_on
    limit ${MAX_REMINDERS_PER_RUN}::int`);

  const rows = due.rows;
  if (rows.length === 0) return 0;
  const accents = new Map<string, string>();
  const messages = [];
  for (const r of rows) {
    if (!accents.has(r.tenant_id)) accents.set(r.tenant_id, await resolveAccentFor(r.tenant_id, r.tenant_id));
    const token = randomBytes(32).toString("base64url");
    await db.insert(learnerLinks).values({
      tenantId: r.tenant_id,
      learnerId: r.learner_id,
      tokenHash: hashLinkToken(token),
      expiresAt: new Date(Date.now() + LINK_LIFETIME_DAYS * 86_400_000),
    });
    const overdue = r.due_on !== null && r.due_on < new Date().toISOString().slice(0, 10);
    const body = simpleEmail({
      heading: overdue ? `Overdue: ${r.course}` : `Reminder: ${r.course}`,
      paragraphs: [
        `Hello ${r.name},`,
        overdue
          ? `Your security course "${r.course}" from ${r.customer} was due on ${r.due_on}.`
          : `Your security course "${r.course}" from ${r.customer} is due on ${r.due_on}.`,
        "It only takes a few minutes. The button below is personal to you; please do not forward it.",
      ],
      buttonLabel: "Open the course",
      url: `${appBaseURL()}/l/${token}`,
      accent: accents.get(r.tenant_id)!,
    });
    messages.push({ to: r.email, subject: overdue ? `Overdue: ${r.course}` : `Reminder: ${r.course}`, ...body });
  }
  const sent = await sendEmails(messages);
  if (sent > 0) {
    const ids = rows.map((r) => r.enrolment_id);
    await db.execute(sql`update enrolments set last_reminded_at = now() where id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`);
  }
  return sent;
}

/** Removes expired learner links so the table does not grow without end. */
export async function pruneLinks(): Promise<number> {
  const result = await getDb().execute(sql`delete from learner_links where expires_at < now() - interval '7 days'`);
  return result.rowCount ?? 0;
}

import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  assignments,
  courseModules,
  courses,
  enrolments,
  learnerLinks,
  learners,
  licences,
  quizQuestions,
  tenants,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { appBaseURL } from "@/lib/base-url";
import { resolveAccentFor } from "@/lib/branding";
import { parseCsv } from "@/lib/csv";
import { emailConfigured, sendEmails, simpleEmail } from "@/lib/email";
import { parseEmail } from "@/lib/invitations";
import { type Actor, inSubtree, type Tx, withTenant } from "@/lib/tenancy";
import { UserError } from "@/lib/validation";

/**
 * Admin side of training: library, people, assignments, links, reports.
 * Every function runs as the admin through withTenant() and re-checks that the
 * customer is beneath them. The database also refuses training rows that would mix
 * two customers (drizzle/0004_training.sql).
 */

const PRODUCT = "training";
export const LINK_LIFETIME_DAYS = 30;
const MAX_IMPORT_ROWS = 2000;
const MAX_IMPORT_BYTES = 1_000_000;

/* ---------- helpers ---------- */

export function hashLinkToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The customer must be a customer tenant beneath the actor. */
async function requireCustomer(tx: Tx, actor: Actor, customerId: string) {
  const [row] = await tx
    .select({ id: tenants.id, name: tenants.name, status: tenants.status })
    .from(tenants)
    .where(
      and(
        eq(tenants.id, customerId),
        eq(tenants.level, "customer"),
        inSubtree(tenants.id, actor.tenantId),
      ),
    )
    .limit(1);
  if (!row) throw new UserError("That customer was not found.");
  return row;
}

/** Trial (not ended), NFR or paid. Suspended or ended trials cannot run training. */
export async function trainingLicenceActive(tx: Tx, customerId: string): Promise<boolean> {
  const [row] = await tx
    .select({ state: licences.state, endsOn: licences.endsOn })
    .from(licences)
    .where(and(eq(licences.tenantId, customerId), eq(licences.product, PRODUCT)))
    .limit(1);
  if (!row) return false;
  if (row.state === "nfr" || row.state === "paid") return true;
  if (row.state === "trial") return !row.endsOn || row.endsOn >= new Date().toISOString().slice(0, 10);
  return false;
}

async function enrolActiveLearners(tx: Tx, customerId: string, assignmentId: string) {
  await tx.execute(sql`
    insert into ${enrolments} (tenant_id, assignment_id, learner_id)
    select ${customerId}::uuid, ${assignmentId}::uuid, l.id from ${learners} l
    where l.tenant_id = ${customerId} and l.status = 'active'
    on conflict (assignment_id, learner_id) do nothing`);
}

async function enrolLearnerInAll(tx: Tx, customerId: string, learnerId: string) {
  await tx.execute(sql`
    insert into ${enrolments} (tenant_id, assignment_id, learner_id)
    select ${customerId}::uuid, a.id, ${learnerId}::uuid from ${assignments} a
    where a.tenant_id = ${customerId} and a.kind = 'standard'
    on conflict (assignment_id, learner_id) do nothing`);
}

/* ---------- library ---------- */

export type LibraryCourse = {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  ownerName: string;
  modules: number;
  questions: number;
};

/** Published courses available at the actor's level: its own, beneath it, and inherited from above. */
export async function listLibrary(actor: Actor): Promise<LibraryCourse[]> {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: courses.id,
        title: courses.title,
        summary: courses.summary,
        minutes: courses.minutes,
        ownerName: tenants.name,
        modules: sql<number>`(select count(*)::int from ${courseModules} m where m.course_id = ${courses.id})`,
        questions: sql<number>`(select count(*)::int from ${quizQuestions} q where q.course_id = ${courses.id})`,
      })
      .from(courses)
      .innerJoin(tenants, eq(tenants.id, courses.ownerTenantId))
      .where(eq(courses.status, "published"))
      .orderBy(asc(courses.title)),
  );
}

/** Courses a given customer can be assigned: owned by the customer or anyone above it. */
export async function coursesForCustomer(actor: Actor, customerId: string) {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .where(
        and(
          eq(courses.status, "published"),
          sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${courses.ownerTenantId} and a.descendant_id = ${customerId})`,
        ),
      )
      .orderBy(asc(courses.title));
  });
}

export async function getCourseForPreview(actor: Actor, courseId: string) {
  return withTenant(actor.tenantId, async (tx) => {
    const [course] = await tx
      .select({
        id: courses.id,
        title: courses.title,
        summary: courses.summary,
        minutes: courses.minutes,
        passMark: courses.passMark,
        ownerName: tenants.name,
      })
      .from(courses)
      .innerJoin(tenants, eq(tenants.id, courses.ownerTenantId))
      .where(eq(courses.id, courseId))
      .limit(1);
    if (!course) return null;
    const modules = await tx
      .select({ title: courseModules.title, body: courseModules.body })
      .from(courseModules)
      .where(eq(courseModules.courseId, courseId))
      .orderBy(asc(courseModules.position));
    const questions = await tx
      .select({
        prompt: quizQuestions.prompt,
        options: quizQuestions.options,
        correctIndex: quizQuestions.correctIndex,
        explanation: quizQuestions.explanation,
      })
      .from(quizQuestions)
      .where(eq(quizQuestions.courseId, courseId))
      .orderBy(asc(quizQuestions.position));
    return { ...course, modules, questions };
  });
}

/* ---------- people ---------- */

export type LearnerRow = {
  id: string;
  name: string;
  email: string;
  department: string;
  status: (typeof learners.$inferSelect)["status"];
  assigned: number;
  completed: number;
};

export async function listLearners(actor: Actor, customerId: string): Promise<LearnerRow[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        id: learners.id,
        name: learners.name,
        email: learners.email,
        department: learners.department,
        status: learners.status,
        // Outer columns are written out in full: in a single-table query Drizzle leaves
        // the table name off, and "id" would then mean the enrolment's own id.
        assigned: sql<number>`(select count(*)::int from ${enrolments} e where e.learner_id = "learners"."id")`,
        completed: sql<number>`(select count(*)::int from ${enrolments} e where e.learner_id = "learners"."id" and e.status = 'completed')`,
      })
      .from(learners)
      .where(eq(learners.tenantId, customerId))
      .orderBy(asc(learners.status), asc(learners.name));
  });
}

function cleanText(raw: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function nameFromEmail(email: string): string {
  return email
    .split("@")[0]!
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join(" ");
}

export async function addLearner(
  actor: Actor,
  customerId: string,
  input: { email: string; name: string; department: string },
): Promise<void> {
  const email = parseEmail(input.email);
  const name = cleanText(input.name, 120) || nameFromEmail(email);
  const department = cleanText(input.department, 80);
  await withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const [row] = await tx
      .insert(learners)
      .values({ tenantId: customerId, email, name, department })
      .onConflictDoUpdate({
        target: [learners.tenantId, learners.email],
        set: { name, department, status: "active" },
      })
      .returning({ id: learners.id });
    await enrolLearnerInAll(tx, customerId, row!.id);
    await recordAudit(tx, actor, customerId, "learner.added", { email });
  });
}

export type ImportResult = { added: number; updated: number; problems: string[] };

/**
 * Imports people from CSV. Needs a header row with an "email" column; "name" and
 * "department" are optional. Existing people are updated and reactivated. New people
 * are enrolled in the customer's current assignments.
 */
export async function importLearners(actor: Actor, customerId: string, csvText: string): Promise<ImportResult> {
  if (csvText.length > MAX_IMPORT_BYTES) throw new UserError("That file is too large (1 MB at most).");
  const rows = parseCsv(csvText);
  if (rows.length < 2) throw new UserError("The file needs a header row and at least one person.");
  const header = rows[0]!.map((h) => h.trim().toLowerCase());
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const emailCol = col(["email", "email address", "e-mail", "mail"]);
  const nameCol = col(["name", "full name", "display name"]);
  const firstCol = col(["first name", "firstname", "given name"]);
  const lastCol = col(["last name", "lastname", "surname"]);
  const deptCol = col(["department", "dept", "team"]);
  if (emailCol < 0) throw new UserError('The header row needs an "email" column.');
  if (rows.length - 1 > MAX_IMPORT_ROWS) throw new UserError(`At most ${MAX_IMPORT_ROWS} people per import.`);

  const problems: string[] = [];
  const people = new Map<string, { email: string; name: string; department: string }>();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    let email: string;
    try {
      email = parseEmail(r[emailCol] ?? "");
    } catch {
      problems.push(`Line ${line}: "${cleanText(r[emailCol] ?? "", 60)}" is not an email address`);
      return;
    }
    const joined = [firstCol >= 0 ? r[firstCol] : "", lastCol >= 0 ? r[lastCol] : ""].join(" ");
    const name = cleanText(nameCol >= 0 ? (r[nameCol] ?? "") : joined, 120) || nameFromEmail(email);
    people.set(email, { email, name, department: cleanText(deptCol >= 0 ? (r[deptCol] ?? "") : "", 80) });
  });

  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const emails = [...people.keys()];
    const existing = emails.length
      ? await tx
          .select({ email: learners.email })
          .from(learners)
          .where(and(eq(learners.tenantId, customerId), inArray(learners.email, emails)))
      : [];
    const known = new Set(existing.map((e) => e.email));

    for (const p of people.values()) {
      const [row] = await tx
        .insert(learners)
        .values({ tenantId: customerId, ...p })
        .onConflictDoUpdate({
          target: [learners.tenantId, learners.email],
          set: { name: p.name, department: p.department, status: "active" },
        })
        .returning({ id: learners.id });
      if (!known.has(p.email)) await enrolLearnerInAll(tx, customerId, row!.id);
    }
    const result = { added: emails.length - known.size, updated: known.size, problems: problems.slice(0, 50) };
    await recordAudit(tx, actor, customerId, "learners.imported", {
      added: result.added,
      updated: result.updated,
      problems: problems.length,
    });
    return result;
  });
}

export async function setLearnerStatus(
  actor: Actor,
  customerId: string,
  learnerId: string,
  status: "active" | "archived",
): Promise<void> {
  await withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    const [row] = await tx
      .update(learners)
      .set({ status })
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, customerId)))
      .returning({ email: learners.email });
    if (!row) throw new UserError("That person was not found.");
    if (status === "archived") {
      // Archived people lose access at once.
      await tx.delete(learnerLinks).where(eq(learnerLinks.learnerId, learnerId));
    } else {
      await enrolLearnerInAll(tx, customerId, learnerId);
    }
    await recordAudit(tx, actor, customerId, status === "archived" ? "learner.archived" : "learner.restored", {
      email: row.email,
    });
  });
}

/* ---------- assignments ---------- */

export type AssignmentRow = {
  id: string;
  kind: (typeof assignments.$inferSelect)["kind"];
  courseTitle: string;
  dueOn: string | null;
  createdAt: Date;
  total: number;
  completed: number;
  started: number;
};

export async function listAssignments(actor: Actor, customerId: string): Promise<AssignmentRow[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        id: assignments.id,
        kind: assignments.kind,
        courseTitle: courses.title,
        dueOn: assignments.dueOn,
        createdAt: assignments.createdAt,
        total: sql<number>`(select count(*)::int from ${enrolments} e join ${learners} l on l.id = e.learner_id where e.assignment_id = ${assignments.id} and l.status = 'active')`,
        completed: sql<number>`(select count(*)::int from ${enrolments} e join ${learners} l on l.id = e.learner_id where e.assignment_id = ${assignments.id} and l.status = 'active' and e.status = 'completed')`,
        started: sql<number>`(select count(*)::int from ${enrolments} e join ${learners} l on l.id = e.learner_id where e.assignment_id = ${assignments.id} and l.status = 'active' and e.status = 'in_progress')`,
      })
      .from(assignments)
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(eq(assignments.tenantId, customerId))
      .orderBy(desc(assignments.createdAt));
  });
}

export function parseDueDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new UserError("Enter a valid due date.");
  }
  const today = new Date().toISOString().slice(0, 10);
  const max = new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10);
  if (value < today || value > max) throw new UserError("The due date must be within the next year.");
  return value;
}

export async function createAssignment(
  actor: Actor,
  customerId: string,
  courseId: string,
  dueOn: string | null,
): Promise<string> {
  return withTenant(actor.tenantId, async (tx) => {
    const customer = await requireCustomer(tx, actor, customerId);
    if (customer.status !== "active" || !(await trainingLicenceActive(tx, customerId))) {
      throw new UserError("This customer's training licence is not active.");
    }
    const [course] = await tx
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .where(
        and(
          eq(courses.id, courseId),
          eq(courses.status, "published"),
          sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${courses.ownerTenantId} and a.descendant_id = ${customerId})`,
        ),
      )
      .limit(1);
    if (!course) throw new UserError("That course is not available to this customer.");

    const [existing] = await tx
      .select({ id: assignments.id, kind: assignments.kind })
      .from(assignments)
      .where(and(eq(assignments.tenantId, customerId), eq(assignments.courseId, courseId)))
      .limit(1);
    if (existing?.kind === "follow_up") {
      // Given so far only to people who clicked a simulation: now give it to everyone.
      await tx.update(assignments).set({ kind: "standard", dueOn }).where(eq(assignments.id, existing.id));
      await enrolActiveLearners(tx, customerId, existing.id);
      await recordAudit(tx, actor, customerId, "assignment.created", { course: course.title, dueOn, fromFollowUp: true });
      return existing.id;
    }
    if (existing) throw new UserError("That course is already assigned to this customer.");

    const [row] = await tx
      .insert(assignments)
      .values({ tenantId: customerId, courseId, dueOn, createdBy: actor.userId })
      .returning({ id: assignments.id });
    await enrolActiveLearners(tx, customerId, row!.id);
    await recordAudit(tx, actor, customerId, "assignment.created", { course: course.title, dueOn });
    return row!.id;
  });
}

export type ProgressRow = {
  enrolmentId: string;
  learnerId: string;
  name: string;
  email: string;
  department: string;
  status: (typeof enrolments.$inferSelect)["status"];
  bestScore: number | null;
  completedAt: Date | null;
  lastRemindedAt: Date | null;
};

export async function assignmentProgress(
  actor: Actor,
  customerId: string,
  assignmentId: string,
): Promise<ProgressRow[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        enrolmentId: enrolments.id,
        learnerId: learners.id,
        name: learners.name,
        email: learners.email,
        department: learners.department,
        status: enrolments.status,
        bestScore: enrolments.bestScore,
        completedAt: enrolments.completedAt,
        lastRemindedAt: enrolments.lastRemindedAt,
      })
      .from(enrolments)
      .innerJoin(learners, eq(learners.id, enrolments.learnerId))
      .where(
        and(
          eq(enrolments.assignmentId, assignmentId),
          eq(enrolments.tenantId, customerId),
          eq(learners.status, "active"),
        ),
      )
      .orderBy(asc(learners.name));
  });
}

/* ---------- learner links and emails ---------- */

async function createLink(tx: Tx, customerId: string, learnerId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await tx.insert(learnerLinks).values({
    tenantId: customerId,
    learnerId,
    tokenHash: hashLinkToken(token),
    expiresAt: new Date(Date.now() + LINK_LIFETIME_DAYS * 86_400_000),
  });
  return `${appBaseURL()}/l/${token}`;
}

/** A fresh personal link for one learner, for the admin to send themselves. */
export async function issueLearnerLink(actor: Actor, customerId: string, learnerId: string): Promise<string> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    if (!(await trainingLicenceActive(tx, customerId))) {
      throw new UserError("This customer's training licence is not active.");
    }
    const [learner] = await tx
      .select({ id: learners.id, email: learners.email, status: learners.status })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, customerId)))
      .limit(1);
    if (!learner || learner.status !== "active") throw new UserError("That person was not found.");
    const link = await createLink(tx, customerId, learnerId);
    await recordAudit(tx, actor, customerId, "learner.link_issued", { email: learner.email });
    return link;
  });
}

/**
 * Emails everyone on an assignment who has not finished it (invitation the first time,
 * reminder after). Each email carries a fresh personal link.
 */
export async function emailAssignment(
  actor: Actor,
  customerId: string,
  assignmentId: string,
): Promise<{ sent: number; skipped: boolean }> {
  if (!emailConfigured()) return { sent: 0, skipped: true };
  const accent = await resolveAccentFor(actor.tenantId, customerId);
  const { messages, ids, customerName, courseTitle } = await withTenant(actor.tenantId, async (tx) => {
    const customer = await requireCustomer(tx, actor, customerId);
    if (!(await trainingLicenceActive(tx, customerId))) {
      throw new UserError("This customer's training licence is not active.");
    }
    const [assignment] = await tx
      .select({ id: assignments.id, title: courses.title, dueOn: assignments.dueOn })
      .from(assignments)
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(and(eq(assignments.id, assignmentId), eq(assignments.tenantId, customerId)))
      .limit(1);
    if (!assignment) throw new UserError("That assignment was not found.");

    const due = await tx
      .select({ enrolmentId: enrolments.id, learnerId: learners.id, name: learners.name, email: learners.email, reminded: enrolments.lastRemindedAt })
      .from(enrolments)
      .innerJoin(learners, eq(learners.id, enrolments.learnerId))
      .where(
        and(
          eq(enrolments.assignmentId, assignmentId),
          ne(enrolments.status, "completed"),
          eq(learners.status, "active"),
        ),
      );

    const messages = [];
    for (const d of due) {
      const url = await createLink(tx, customerId, d.learnerId);
      const body = simpleEmail({
        heading: d.reminded ? `Reminder: ${assignment.title}` : `Your security training: ${assignment.title}`,
        paragraphs: [
          `Hello ${d.name},`,
          `${customer.name} has asked you to complete a short security course: "${assignment.title}".`,
          assignment.dueOn ? `Please finish it by ${assignment.dueOn}.` : "It takes about ten minutes.",
          "The button below is personal to you; please do not forward it.",
        ],
        buttonLabel: "Start the course",
        url,
        accent,
      });
      messages.push({ to: d.email, subject: d.reminded ? `Reminder: ${assignment.title}` : assignment.title, ...body });
    }
    return { messages, ids: due.map((d) => d.enrolmentId), customerName: customer.name, courseTitle: assignment.title };
  });

  const sent = await sendEmails(messages);
  if (sent > 0) {
    await withTenant(actor.tenantId, async (tx) => {
      await tx.update(enrolments).set({ lastRemindedAt: new Date() }).where(inArray(enrolments.id, ids));
      await recordAudit(tx, actor, customerId, "assignment.emailed", { course: courseTitle, customer: customerName, sent });
    });
  }
  return { sent, skipped: false };
}

/* ---------- reports ---------- */

export type ReportRow = {
  name: string;
  email: string;
  department: string;
  course: string;
  dueOn: string | null;
  status: (typeof enrolments.$inferSelect)["status"];
  bestScore: number | null;
  completedAt: Date | null;
  certificateCode: string | null;
  enrolmentId: string;
};

export async function customerReport(actor: Actor, customerId: string): Promise<ReportRow[]> {
  return withTenant(actor.tenantId, async (tx) => {
    await requireCustomer(tx, actor, customerId);
    return tx
      .select({
        name: learners.name,
        email: learners.email,
        department: learners.department,
        course: courses.title,
        dueOn: assignments.dueOn,
        status: enrolments.status,
        bestScore: enrolments.bestScore,
        completedAt: enrolments.completedAt,
        certificateCode: enrolments.certificateCode,
        enrolmentId: enrolments.id,
      })
      .from(enrolments)
      .innerJoin(learners, eq(learners.id, enrolments.learnerId))
      .innerJoin(assignments, eq(assignments.id, enrolments.assignmentId))
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(and(eq(enrolments.tenantId, customerId), eq(learners.status, "active")))
      .orderBy(asc(courses.title), asc(learners.name));
  });
}

/** Certificate details for an admin, for a customer beneath them. */
export async function certificateForAdmin(actor: Actor, customerId: string, enrolmentId: string) {
  return withTenant(actor.tenantId, async (tx) => {
    const customer = await requireCustomer(tx, actor, customerId);
    const [row] = await tx
      .select({
        name: learners.name,
        course: courses.title,
        completedAt: enrolments.completedAt,
        code: enrolments.certificateCode,
        score: enrolments.bestScore,
      })
      .from(enrolments)
      .innerJoin(learners, eq(learners.id, enrolments.learnerId))
      .innerJoin(assignments, eq(assignments.id, enrolments.assignmentId))
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(
        and(
          eq(enrolments.id, enrolmentId),
          eq(enrolments.tenantId, customerId),
          eq(enrolments.status, "completed"),
        ),
      )
      .limit(1);
    return row ? { ...row, customerName: customer.name } : null;
  });
}

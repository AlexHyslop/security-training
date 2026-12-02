import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import {
  assignments,
  courseModules,
  courses,
  enrolments,
  learnerLinks,
  learners,
  quizAttempts,
  quizQuestions,
  tenants,
} from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { resolveAccentFor } from "@/lib/branding";
import { hashLinkToken, trainingLicenceActive } from "@/lib/training";
import { withTenant } from "@/lib/tenancy";
import { UserError } from "@/lib/validation";

/**
 * Learner access. Learners have no account and no password.
 *
 * 1. A personal link /l/<token> carries 32 random bytes; only the SHA-256 hash is
 *    stored, links expire after 30 days and are deleted when a person is archived.
 * 2. Opening it sets an HMAC-signed, HTTP-only cookie (12 hours) naming the link, so
 *    the token is not carried from page to page.
 * 3. Every request re-checks the link, the learner, the customer and its licence, then
 *    reads through withTenant(customer) and always filters by the learner's own id.
 *
 * The cookie is signed with a key derived from BETTER_AUTH_SECRET.
 */

export const LEARNER_COOKIE = "learner_session";
const SESSION_HOURS = 12;

function signingKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update("learner-session-v1").digest();
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

export function makeSessionValue(linkId: string): { value: string; maxAge: number } {
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const payload = `${linkId}.${exp}`;
  return { value: `${payload}.${sign(payload)}`, maxAge: SESSION_HOURS * 3600 };
}

function readSessionValue(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [linkId, exp, sig] = parts as [string, string, string];
  const expected = Buffer.from(sign(`${linkId}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  if (!/^[0-9a-f-]{36}$/.test(linkId)) return null;
  return linkId;
}

/** Looks up a link token from /l/<token>. The token is the credential, so this reads by hash only. */
export async function exchangeLinkToken(rawToken: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) return null;
  const [link] = await getDb()
    .update(learnerLinks)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(learnerLinks.tokenHash, hashLinkToken(rawToken)), gt(learnerLinks.expiresAt, sql`now()`)))
    .returning({ id: learnerLinks.id });
  return link?.id ?? null;
}

export type LearnerSession = {
  learnerId: string;
  name: string;
  customerId: string;
  customerName: string;
};

/** The current learner, or null if the cookie is missing, forged, expired or no longer valid. */
export async function getLearnerSession(): Promise<LearnerSession | null> {
  const linkId = readSessionValue((await cookies()).get(LEARNER_COOKIE)?.value);
  if (!linkId) return null;

  const [row] = await getDb()
    .select({
      learnerId: learners.id,
      name: learners.name,
      learnerStatus: learners.status,
      customerId: tenants.id,
      customerName: tenants.name,
      customerStatus: tenants.status,
    })
    .from(learnerLinks)
    .innerJoin(learners, eq(learners.id, learnerLinks.learnerId))
    .innerJoin(tenants, eq(tenants.id, learnerLinks.tenantId))
    .where(and(eq(learnerLinks.id, linkId), gt(learnerLinks.expiresAt, sql`now()`)))
    .limit(1);
  if (!row || row.learnerStatus !== "active" || row.customerStatus !== "active") return null;

  const licensed = await withTenant(row.customerId, (tx) => trainingLicenceActive(tx, row.customerId));
  if (!licensed) return null;
  return { learnerId: row.learnerId, name: row.name, customerId: row.customerId, customerName: row.customerName };
}

export async function learnerAccent(session: LearnerSession): Promise<string> {
  return resolveAccentFor(session.customerId, session.customerId);
}

/* ---------- what the learner sees ---------- */

export async function learnerEnrolments(session: LearnerSession) {
  return withTenant(session.customerId, (tx) =>
    tx
      .select({
        id: enrolments.id,
        course: courses.title,
        summary: courses.summary,
        minutes: courses.minutes,
        status: enrolments.status,
        dueOn: assignments.dueOn,
        modulesDone: enrolments.modulesDone,
        totalModules: sql<number>`(select count(*)::int from ${courseModules} m where m.course_id = ${courses.id})`,
      })
      .from(enrolments)
      .innerJoin(assignments, eq(assignments.id, enrolments.assignmentId))
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(and(eq(enrolments.learnerId, session.learnerId), eq(enrolments.tenantId, session.customerId)))
      .orderBy(asc(enrolments.status), asc(assignments.dueOn)),
  );
}

async function ownEnrolment(session: LearnerSession, enrolmentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(enrolmentId)) return null;
  return withTenant(session.customerId, async (tx) => {
    const [row] = await tx
      .select({
        id: enrolments.id,
        status: enrolments.status,
        modulesDone: enrolments.modulesDone,
        bestScore: enrolments.bestScore,
        completedAt: enrolments.completedAt,
        certificateCode: enrolments.certificateCode,
        courseId: courses.id,
        course: courses.title,
        passMark: courses.passMark,
      })
      .from(enrolments)
      .innerJoin(assignments, eq(assignments.id, enrolments.assignmentId))
      .innerJoin(courses, eq(courses.id, assignments.courseId))
      .where(
        and(
          eq(enrolments.id, enrolmentId),
          eq(enrolments.learnerId, session.learnerId),
          eq(enrolments.tenantId, session.customerId),
        ),
      )
      .limit(1);
    return row ?? null;
  });
}

/** The course as the learner sees it. Correct answers are never sent to the browser. */
export async function learnerCourse(session: LearnerSession, enrolmentId: string) {
  const enrolment = await ownEnrolment(session, enrolmentId);
  if (!enrolment) return null;
  return withTenant(session.customerId, async (tx) => {
    const modules = await tx
      .select({ position: courseModules.position, title: courseModules.title, body: courseModules.body })
      .from(courseModules)
      .where(eq(courseModules.courseId, enrolment.courseId))
      .orderBy(asc(courseModules.position));
    const questions = await tx
      .select({ id: quizQuestions.id, prompt: quizQuestions.prompt, options: quizQuestions.options })
      .from(quizQuestions)
      .where(eq(quizQuestions.courseId, enrolment.courseId))
      .orderBy(asc(quizQuestions.position));
    return {
      enrolment,
      modules,
      questions: questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: Array.isArray(q.options) ? q.options.map(String) : [],
      })),
    };
  });
}

/** Marks the next module as read. Modules must be done in order. */
export async function completeModule(session: LearnerSession, enrolmentId: string, position: number) {
  const enrolment = await ownEnrolment(session, enrolmentId);
  if (!enrolment) throw new UserError("That course was not found.");
  if (enrolment.status === "completed") return;
  if (position !== enrolment.modulesDone + 1) return;
  await withTenant(session.customerId, (tx) =>
    tx
      .update(enrolments)
      .set({ modulesDone: position, status: "in_progress" })
      .where(and(eq(enrolments.id, enrolment.id), eq(enrolments.learnerId, session.learnerId))),
  );
}

export type QuizResult = {
  score: number;
  passed: boolean;
  passMark: number;
  results: { correct: boolean; explanation: string }[];
};

/** Marks the quiz on the server against the stored answers. */
export async function submitQuiz(
  session: LearnerSession,
  enrolmentId: string,
  answers: Record<string, number>,
): Promise<QuizResult> {
  const course = await learnerCourse(session, enrolmentId);
  if (!course) throw new UserError("That course was not found.");
  const { enrolment, modules } = course;
  if (enrolment.modulesDone < modules.length) throw new UserError("Finish the lessons before the quiz.");

  return withTenant(session.customerId, async (tx) => {
    const key = await tx
      .select({ id: quizQuestions.id, correctIndex: quizQuestions.correctIndex, explanation: quizQuestions.explanation })
      .from(quizQuestions)
      .where(eq(quizQuestions.courseId, enrolment.courseId))
      .orderBy(asc(quizQuestions.position));
    if (key.length === 0) throw new UserError("This course has no quiz yet.");

    // Only answers to this course's questions are kept, and only as whole numbers.
    const clean: Record<string, number | null> = Object.fromEntries(
      key.map((q) => [q.id, Number.isInteger(answers[q.id]) ? answers[q.id]! : null]),
    );
    const results = key.map((q) => ({ correct: clean[q.id] === q.correctIndex, explanation: q.explanation }));
    const score = Math.round((results.filter((r) => r.correct).length / key.length) * 100);
    const passed = score >= enrolment.passMark;

    await tx.insert(quizAttempts).values({
      tenantId: session.customerId,
      enrolmentId: enrolment.id,
      answers: clean,
      score,
      passed,
    });

    const best = Math.max(score, enrolment.bestScore ?? 0);
    if (passed && enrolment.status !== "completed") {
      await tx
        .update(enrolments)
        .set({
          status: "completed",
          bestScore: best,
          completedAt: new Date(),
          certificateCode: enrolment.certificateCode ?? randomBytes(6).toString("hex").toUpperCase(),
        })
        .where(eq(enrolments.id, enrolment.id));
      await recordAudit(
        tx,
        { userId: `learner:${session.learnerId}`, tenantId: session.customerId, tenantName: session.customerName, level: "customer", role: "technician" },
        session.customerId,
        "training.completed",
        { course: enrolment.course, score },
      );
    } else {
      await tx.update(enrolments).set({ bestScore: best }).where(eq(enrolments.id, enrolment.id));
    }
    return { score, passed, passMark: enrolment.passMark, results };
  });
}

export async function learnerCertificate(session: LearnerSession, enrolmentId: string) {
  const enrolment = await ownEnrolment(session, enrolmentId);
  if (!enrolment || enrolment.status !== "completed" || !enrolment.completedAt) return null;
  return {
    name: session.name,
    customerName: session.customerName,
    course: enrolment.course,
    completedAt: enrolment.completedAt,
    code: enrolment.certificateCode,
    score: enrolment.bestScore,
  };
}

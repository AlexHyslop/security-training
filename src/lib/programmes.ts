import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { courses, customerProgrammes, programmeItems, programmes, tenants } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { type Actor, inSubtree, type Tx, withTenant } from "@/lib/tenancy";
import { trainingLicenceActive } from "@/lib/training";
import { UserError } from "@/lib/validation";

/**
 * Programmes: a year of courses. Applying one to a customer records it; each course is
 * assigned when its month arrives (straight away for month 0, then by the daily job).
 * The database refuses programmes or courses from outside the customer's branch.
 */

export type ProgrammeSummary = {
  id: string;
  name: string;
  description: string;
  ownerName: string;
  items: { courseId: string; course: string; monthOffset: number }[];
  customers: number;
};

export async function listProgrammes(actor: Actor): Promise<ProgrammeSummary[]> {
  return withTenant(actor.tenantId, async (tx) => {
    const rows = await tx
      .select({
        id: programmes.id,
        name: programmes.name,
        description: programmes.description,
        ownerName: tenants.name,
        customers: sql<number>`(
          select count(*)::int from ${customerProgrammes} cp
          where cp.programme_id = ${programmes.id}
            and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = cp.tenant_id))`,
      })
      .from(programmes)
      .innerJoin(tenants, eq(tenants.id, programmes.ownerTenantId))
      .orderBy(asc(programmes.name));
    const items = rows.length
      ? await tx
          .select({
            programmeId: programmeItems.programmeId,
            courseId: courses.id,
            course: courses.title,
            monthOffset: programmeItems.monthOffset,
          })
          .from(programmeItems)
          .innerJoin(courses, eq(courses.id, programmeItems.courseId))
          .where(inArray(programmeItems.programmeId, rows.map((r) => r.id)))
          .orderBy(asc(programmeItems.monthOffset))
      : [];
    return rows.map((r) => ({ ...r, items: items.filter((i) => i.programmeId === r.id) }));
  });
}

/** Customers beneath the actor that can run this programme, and whether they already do. */
export async function customersForProgramme(actor: Actor, programmeId: string) {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: tenants.id,
        name: tenants.name,
        running: sql<boolean>`exists (select 1 from ${customerProgrammes} cp where cp.tenant_id = ${tenants.id} and cp.programme_id = ${programmeId})`,
      })
      .from(tenants)
      .innerJoin(programmes, eq(programmes.id, programmeId))
      .where(
        and(
          eq(tenants.level, "customer"),
          eq(tenants.status, "active"),
          inSubtree(tenants.id, actor.tenantId),
          sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${programmes.ownerTenantId} and a.descendant_id = ${tenants.id})`,
        ),
      )
      .orderBy(asc(tenants.name)),
  );
}

/** Programmes a customer can run (owned by it or above it). */
export async function programmesForCustomer(actor: Actor, customerId: string) {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({ id: programmes.id, name: programmes.name })
      .from(programmes)
      .where(
        sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${programmes.ownerTenantId} and a.descendant_id = ${customerId})`,
      )
      .orderBy(asc(programmes.name)),
  );
}

/**
 * Assigns every programme course whose month has arrived and is not yet assigned.
 * Due 30 days after delivery. Returns the new assignment ids.
 * Works inside a tenant transaction (admin) or as the owner (daily job).
 */
export async function deliverDueItems(db: Tx | Db, customerId?: string): Promise<{ id: string; tenantId: string }[]> {
  const filter = customerId ? sql`and cp.tenant_id = ${customerId}::uuid` : sql``;
  const created = await db.execute<{ id: string; tenant_id: string }>(sql`
    with due as (
      select cp.tenant_id, pi.course_id, cp.programme_id,
             (cp.starts_on + make_interval(months => pi.month_offset))::date as deliver_on
      from customer_programmes cp
      join programme_items pi on pi.programme_id = cp.programme_id
      join tenants t on t.id = cp.tenant_id and t.status = 'active'
      join licences lc on lc.tenant_id = cp.tenant_id and lc.product = 'training'
      where (cp.starts_on + make_interval(months => pi.month_offset))::date <= current_date
        and (lc.state in ('paid', 'nfr') or (lc.state = 'trial' and (lc.ends_on is null or lc.ends_on >= current_date)))
        ${filter}
    ),
    inserted as (
      insert into assignments (tenant_id, course_id, due_on, created_by)
      select distinct on (tenant_id, course_id) tenant_id, course_id, greatest(deliver_on, current_date) + 30, 'programme:' || programme_id
      from due
      on conflict (tenant_id, course_id) do nothing
      returning id, tenant_id
    ),
    enrolled as (
      insert into enrolments (tenant_id, assignment_id, learner_id)
      select i.tenant_id, i.id, l.id from inserted i
      join learners l on l.tenant_id = i.tenant_id and l.status = 'active'
      on conflict (assignment_id, learner_id) do nothing
      returning 1
    )
    select id, tenant_id from inserted`);
  return created.rows.map((r) => ({ id: r.id, tenantId: r.tenant_id }));
}

export function parseStartDate(raw: string): string {
  const value = raw.trim() || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new UserError("Enter a valid start date.");
  }
  const min = new Date(Date.now() - 31 * 86_400_000).toISOString().slice(0, 10);
  const max = new Date(Date.now() + 366 * 86_400_000).toISOString().slice(0, 10);
  if (value < min || value > max) throw new UserError("The start date must be within the next year.");
  return value;
}

/** Applies a programme to one or many customers beneath the actor. */
export async function applyProgramme(
  actor: Actor,
  programmeId: string,
  customerIds: string[],
  startsOn: string,
): Promise<{ applied: number; skipped: string[]; assigned: number }> {
  if (customerIds.length === 0) throw new UserError("Choose at least one customer.");
  if (customerIds.length > 500) throw new UserError("At most 500 customers at once.");
  const skipped: string[] = [];
  let applied = 0;
  let assigned = 0;

  for (const customerId of customerIds) {
    await withTenant(actor.tenantId, async (tx) => {
      const [customer] = await tx
        .select({ id: tenants.id, name: tenants.name })
        .from(tenants)
        .where(and(eq(tenants.id, customerId), eq(tenants.level, "customer"), inSubtree(tenants.id, actor.tenantId)))
        .limit(1);
      if (!customer) throw new UserError("One of those customers was not found.");
      if (!(await trainingLicenceActive(tx, customerId))) {
        skipped.push(`${customer.name} (licence not active)`);
        return;
      }
      const [programme] = await tx
        .select({ id: programmes.id, name: programmes.name })
        .from(programmes)
        .where(
          and(
            eq(programmes.id, programmeId),
            sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${programmes.ownerTenantId} and a.descendant_id = ${customerId})`,
          ),
        )
        .limit(1);
      if (!programme) throw new UserError("That programme is not available to one of those customers.");

      const inserted = await tx
        .insert(customerProgrammes)
        .values({ tenantId: customerId, programmeId, startsOn, appliedBy: actor.userId })
        .onConflictDoNothing()
        .returning({ id: customerProgrammes.id });
      if (inserted.length === 0) {
        skipped.push(`${customer.name} (already running it)`);
        return;
      }
      const delivered = await deliverDueItems(tx, customerId);
      applied++;
      assigned += delivered.length;
      await recordAudit(tx, actor, customerId, "programme.applied", {
        programme: programme.name,
        startsOn,
        assignedNow: delivered.length,
      });
    });
  }
  return { applied, skipped, assigned };
}

/** Daily job: deliver due programme courses for every customer. Runs as the owner. */
export async function deliverAllProgrammes(): Promise<{ id: string; tenantId: string }[]> {
  return deliverDueItems(getDb());
}

/** Courses the actor's own tenant can put in a programme (owned by it or above it). */
export async function coursesForOwner(actor: Actor) {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .where(
        and(
          eq(courses.status, "published"),
          sql`exists (select 1 from tenant_ancestors a where a.ancestor_id = ${courses.ownerTenantId} and a.descendant_id = ${actor.tenantId})`,
        ),
      )
      .orderBy(asc(courses.title)),
  );
}

/** Creates a programme owned by the actor's tenant. items: courseId -> month (0–11). */
export async function createProgramme(
  actor: Actor,
  input: { name: string; description: string; items: { courseId: string; monthOffset: number }[] },
): Promise<string> {
  if (input.items.length === 0) throw new UserError("Put at least one course in a month.");
  if (input.items.some((i) => !Number.isInteger(i.monthOffset) || i.monthOffset < 0 || i.monthOffset > 11)) {
    throw new UserError("Months must be between 1 and 12.");
  }
  return withTenant(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(programmes)
      .values({ ownerTenantId: actor.tenantId, name: input.name, description: input.description })
      .returning({ id: programmes.id });
    for (const item of input.items) {
      await tx.insert(programmeItems).values({
        programmeId: row!.id,
        ownerTenantId: actor.tenantId,
        courseId: item.courseId,
        monthOffset: item.monthOffset,
      });
    }
    await recordAudit(tx, actor, actor.tenantId, "programme.created", { name: input.name, courses: input.items.length });
    return row!.id;
  });
}

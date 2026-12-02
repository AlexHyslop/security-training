import { sql } from "drizzle-orm";
import { type Actor, type Tx, withTenant } from "@/lib/tenancy";
import { UserError } from "@/lib/validation";

/**
 * Roll-up and monthly reports, and the usage statement. All read through withTenant()
 * and filter to the actor's subtree explicitly; row-level security backs that up.
 */

export function parseMonth(raw: string | undefined): string {
  if (!raw) {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) throw new UserError("Choose a valid month.");
  return raw;
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function rows<T>(result: { rows: unknown[] }): T[] {
  return result.rows as T[];
}

export type RollupRow = {
  id: string;
  name: string;
  partner: string | null;
  people: number;
  assigned: number;
  completed: number;
  completed_in_month: number;
  overdue: number;
  avg_score: number | null;
};

export async function rollup(actor: Actor, month: string): Promise<RollupRow[]> {
  const start = `${month}-01`;
  return withTenant(actor.tenantId, async (tx: Tx) =>
    rows<RollupRow>(
      await tx.execute(sql`
        select t.id, t.name, p.name as partner,
          (select count(*)::int from learners l where l.tenant_id = t.id and l.status = 'active') as people,
          (select count(*)::int from enrolments e join learners l on l.id = e.learner_id and l.status = 'active' where e.tenant_id = t.id) as assigned,
          (select count(*)::int from enrolments e join learners l on l.id = e.learner_id and l.status = 'active' where e.tenant_id = t.id and e.status = 'completed') as completed,
          (select count(*)::int from enrolments e where e.tenant_id = t.id and e.completed_at >= ${start}::date and e.completed_at < (${start}::date + interval '1 month')) as completed_in_month,
          (select count(*)::int from enrolments e join assignments a on a.id = e.assignment_id join learners l on l.id = e.learner_id and l.status = 'active'
             where e.tenant_id = t.id and e.status <> 'completed' and a.due_on < current_date) as overdue,
          (select round(avg(e.best_score))::int from enrolments e where e.tenant_id = t.id and e.status = 'completed') as avg_score
        from tenants t
        left join tenants p on p.id = t.parent_id
        where t.level = 'customer'
          and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = t.id)
        order by p.name, t.name`),
    ),
  );
}

export type MonthlyReport = {
  totals: { people: number; assigned: number; completed: number; completed_in_month: number; overdue: number; avg_score: number | null };
  courses: { course: string; due_on: string | null; assigned: number; completed: number }[];
  outstanding: { name: string; department: string; course: string; due_on: string | null }[];
};

export async function monthlyReport(actor: Actor, customerId: string, month: string): Promise<MonthlyReport | null> {
  const start = `${month}-01`;
  return withTenant(actor.tenantId, async (tx: Tx) => {
    const allowed = await tx.execute(sql`
      select 1 from tenants t where t.id = ${customerId} and t.level = 'customer'
        and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = t.id)`);
    if (allowed.rows.length === 0) return null;

    const [totals] = rows<MonthlyReport["totals"]>(
      await tx.execute(sql`
        select
          (select count(*)::int from learners l where l.tenant_id = ${customerId} and l.status = 'active') as people,
          count(*)::int as assigned,
          count(*) filter (where e.status = 'completed')::int as completed,
          count(*) filter (where e.completed_at >= ${start}::date and e.completed_at < (${start}::date + interval '1 month'))::int as completed_in_month,
          count(*) filter (where e.status <> 'completed' and a.due_on < current_date)::int as overdue,
          round(avg(e.best_score) filter (where e.status = 'completed'))::int as avg_score
        from enrolments e
        join learners l on l.id = e.learner_id and l.status = 'active'
        join assignments a on a.id = e.assignment_id
        where e.tenant_id = ${customerId}`),
    );
    const courses = rows<MonthlyReport["courses"][number]>(
      await tx.execute(sql`
        select c.title as course, a.due_on::text as due_on, count(e.id)::int as assigned,
               count(e.id) filter (where e.status = 'completed')::int as completed
        from assignments a
        join courses c on c.id = a.course_id
        left join enrolments e on e.assignment_id = a.id
          and exists (select 1 from learners l where l.id = e.learner_id and l.status = 'active')
        where a.tenant_id = ${customerId}
        group by c.title, a.due_on order by a.due_on nulls last`),
    );
    const outstanding = rows<MonthlyReport["outstanding"][number]>(
      await tx.execute(sql`
        select l.name, l.department, c.title as course, a.due_on::text as due_on
        from enrolments e
        join learners l on l.id = e.learner_id and l.status = 'active'
        join assignments a on a.id = e.assignment_id
        join courses c on c.id = a.course_id
        where e.tenant_id = ${customerId} and e.status <> 'completed'
        order by a.due_on nulls last, l.name limit 200`),
    );
    return { totals: totals!, courses, outstanding };
  });
}

export type UsageRow = {
  customer: string | null;
  msp: string;
  licence_state: string | null;
  active_users: number;
};

/**
 * Active people counted on the first run of the month, per customer. Distributors see
 * totals per MSP only (the agreed default); other levels see each customer.
 */
export async function usageStatement(actor: Actor, month: string): Promise<{ rows: UsageRow[]; byMsp: boolean }> {
  const byMsp = actor.level === "distributor";
  return withTenant(actor.tenantId, async (tx: Tx) => {
    const result = byMsp
      ? await tx.execute(sql`
          select null as customer, m.name as msp, null as licence_state, coalesce(sum(u.active_users), 0)::int as active_users
          from usage_snapshots u
          join tenants c on c.id = u.tenant_id
          join tenants m on m.id = c.parent_id
          where u.month = ${`${month}-01`}::date and u.product = 'training'
            and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = u.tenant_id)
          group by m.name order by m.name`)
      : await tx.execute(sql`
          select c.name as customer, m.name as msp, u.licence_state::text as licence_state, u.active_users
          from usage_snapshots u
          join tenants c on c.id = u.tenant_id
          join tenants m on m.id = c.parent_id
          where u.month = ${`${month}-01`}::date and u.product = 'training'
            and exists (select 1 from tenant_ancestors a where a.ancestor_id = ${actor.tenantId} and a.descendant_id = u.tenant_id)
          order by m.name, c.name`);
    return { rows: rows<UsageRow>(result), byMsp };
  });
}

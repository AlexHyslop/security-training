import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { enrolments, learners, licences, quizAttempts, tenants } from "@/db/schema";
import { type Actor, inSubtree, withTenant } from "@/lib/tenancy";

export type LicenceState = (typeof licences.$inferSelect)["state"];

export type CustomerRow = {
  id: string;
  name: string;
  status: (typeof tenants.$inferSelect)["status"];
  partnerName: string | null;
  licence: LicenceState | null;
  licenceEndsOn: string | null;
  users: number;
  completion: number | null;
  lastActivity: Date | null;
};

const PRODUCT = "training";

/** Every customer beneath the actor, with its training licence and this month's user count. */
export async function listCustomers(actor: Actor): Promise<CustomerRow[]> {
  const partner = alias(tenants, "partner");

  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: tenants.id,
        name: tenants.name,
        status: tenants.status,
        partnerName: partner.name,
        licence: licences.state,
        licenceEndsOn: licences.endsOn,
        users: sql<number>`(select count(*)::int from ${learners} l where l.tenant_id = ${tenants.id} and l.status = 'active')`,
        completion: sql<number | null>`(
          select case when count(*) = 0 then null
                      else round(100.0 * count(*) filter (where e.status = 'completed') / count(*))::int end
          from ${enrolments} e join ${learners} l on l.id = e.learner_id
          where e.tenant_id = ${tenants.id} and l.status = 'active')`,
        lastActivity: sql<Date | null>`(
          select max(q.created_at) from ${quizAttempts} q where q.tenant_id = ${tenants.id})`,
      })
      .from(tenants)
      .leftJoin(partner, eq(partner.id, tenants.parentId))
      .leftJoin(
        licences,
        and(eq(licences.tenantId, tenants.id), eq(licences.product, PRODUCT)),
      )
      .where(
        and(eq(tenants.level, "customer"), inSubtree(tenants.id, actor.tenantId)),
      )
      .orderBy(asc(tenants.name)),
  );
}

/** Days from today until an ISO date (negative if past). */
export function daysUntil(isoDate: string): number {
  const end = new Date(`${isoDate}T00:00:00Z`).getTime();
  const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
  return Math.round((end - today) / 86_400_000);
}

import { and, asc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { licences, tenants, usageSnapshots } from "@/db/schema";
import { type Actor, inSubtree, withTenant } from "@/lib/tenancy";

export type LicenceState = (typeof licences.$inferSelect)["state"];

export type CustomerRow = {
  id: string;
  name: string;
  status: (typeof tenants.$inferSelect)["status"];
  partnerName: string | null;
  licence: LicenceState | null;
  licenceEndsOn: string | null;
  users: number | null;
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
        users: usageSnapshots.activeUsers,
      })
      .from(tenants)
      .leftJoin(partner, eq(partner.id, tenants.parentId))
      .leftJoin(
        licences,
        and(eq(licences.tenantId, tenants.id), eq(licences.product, PRODUCT)),
      )
      .leftJoin(
        usageSnapshots,
        and(
          eq(usageSnapshots.tenantId, tenants.id),
          eq(usageSnapshots.product, PRODUCT),
          eq(usageSnapshots.month, sql`date_trunc('month', current_date)::date`),
        ),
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

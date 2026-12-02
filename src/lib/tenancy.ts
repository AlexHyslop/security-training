import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { tenantAncestors } from "@/db/schema";

/**
 * The single place tenant visibility is decided.
 * Rule: a user may see their own tenant and everything beneath it, never sideways or up.
 */

/** Ids of the tenant itself and every tenant beneath it. */
export async function visibleTenantIds(
  db: Db,
  actorTenantId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: tenantAncestors.descendantId })
    .from(tenantAncestors)
    .where(eq(tenantAncestors.ancestorId, actorTenantId));
  return rows.map((r) => r.id);
}

/** True when the target is the actor's own tenant or beneath it. */
export async function canAccessTenant(
  db: Db,
  actorTenantId: string,
  targetTenantId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: tenantAncestors.descendantId })
    .from(tenantAncestors)
    .where(
      and(
        eq(tenantAncestors.ancestorId, actorTenantId),
        eq(tenantAncestors.descendantId, targetTenantId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Throws unless the actor may act on the target. Call at the top of every server action. */
export async function assertCanAccessTenant(
  db: Db,
  actorTenantId: string,
  targetTenantId: string,
): Promise<void> {
  if (!(await canAccessTenant(db, actorTenantId, targetTenantId))) {
    throw new Error("Not allowed: tenant is outside your part of the tree.");
  }
}

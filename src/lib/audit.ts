import { auditLog } from "@/db/schema";
import type { Actor, Tx } from "@/lib/tenancy";

/**
 * Records a change made on a tenant's behalf. Call inside the same withTenant()
 * transaction as the change, so the entry and the change succeed or fail together.
 * Row-level security only accepts entries written as the actor's own tenant about a
 * tenant the actor can see.
 */
export async function recordAudit(
  tx: Tx,
  actor: Actor,
  targetTenantId: string,
  action: string,
  detail?: Record<string, unknown>,
): Promise<void> {
  await tx.insert(auditLog).values({
    actorUserId: actor.userId,
    actorTenantId: actor.tenantId,
    targetTenantId,
    action,
    // While viewing as another tenant, say so in every entry.
    detail: actor.viewedFrom
      ? { ...(detail ?? {}), viewedAsBy: actor.viewedFrom.tenantName, viewedAsById: actor.viewedFrom.tenantId }
      : (detail ?? null),
  });
}

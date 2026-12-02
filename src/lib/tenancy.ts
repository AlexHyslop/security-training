import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { type Db, getDb } from "@/db";
import { memberships, tenantAncestors, tenants } from "@/db/schema";

/**
 * The single place tenant visibility is decided.
 *
 * Rule: a signed-in admin sees their own tenant and everything beneath it, never
 * sideways. Names and inherited settings of the tenants above are readable, nothing
 * else about them.
 *
 * Two lines of defence:
 * 1. Every tenant-scoped query runs through withTenant() and filters with
 *    inSubtree(); feature code never reads tenant data any other way.
 * 2. withTenant() also switches to the database role app_runtime, where Postgres
 *    row-level security applies the same rule (drizzle/0001_tenant_rules.sql). A
 *    query that forgets its filter still cannot return another branch's rows.
 *
 * scripts/isolation-check.sql and scripts/predeploy.ts check both on every deploy.
 */

export type TenantLevel = (typeof tenants.$inferSelect)["level"];

export type Actor = {
  userId: string;
  tenantId: string;
  tenantName: string;
  level: TenantLevel;
  role: (typeof memberships.$inferSelect)["role"];
  /** Set while a higher-level admin is viewing as this tenant ("view as"). */
  viewedFrom?: { tenantId: string; tenantName: string };
};

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const levelOrder: TenantLevel[] = [
  "platform",
  "provider",
  "distributor",
  "msp",
  "customer",
];

/**
 * Runs fn in a transaction acting as the given tenant. Row-level security is on
 * for everything fn does.
 */
export async function withTenant<T>(
  actorTenantId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`set local role app_runtime`);
    await tx.execute(
      sql`select set_config('app.actor_tenant', ${actorTenantId}, true)`,
    );
    return fn(tx);
  });
}

/** SQL condition: the tenant in `column` is the actor's own tenant or beneath it. */
export function inSubtree(column: AnyPgColumn, actorTenantId: string): SQL {
  return sql`exists (select 1 from ${tenantAncestors} where ${tenantAncestors.ancestorId} = ${actorTenantId} and ${tenantAncestors.descendantId} = ${column})`;
}

/**
 * Which tenant a signed-in user acts as. This runs before any tenant is known, so it
 * reads memberships directly for that one user id (which came from a verified
 * session). If someone belongs to more than one tenant, the highest level wins for
 * now; a tenant switcher comes later.
 */
export async function resolveActor(userId: string): Promise<Actor | null> {
  const rows = await getDb()
    .select({
      tenantId: tenants.id,
      tenantName: tenants.name,
      level: tenants.level,
      role: memberships.role,
      status: tenants.status,
    })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(eq(memberships.userId, userId));

  const active = rows
    .filter((r) => r.status === "active")
    .sort((a, b) => levelOrder.indexOf(a.level) - levelOrder.indexOf(b.level));
  const top = active[0];
  if (!top) return null;
  return {
    userId,
    tenantId: top.tenantId,
    tenantName: top.tenantName,
    level: top.level,
    role: top.role,
  };
}

/**
 * "View as": a higher-level admin steps into a distributor or MSP beneath them and
 * sees exactly what that tenant sees. Returns the viewed actor, or null if the target
 * is not a distributor/MSP strictly beneath the real actor.
 */
export async function viewAsActor(real: Actor, targetTenantId: string): Promise<Actor | null> {
  if (targetTenantId === real.tenantId) return null;
  return withTenant(real.tenantId, async (tx) => {
    const [target] = await tx
      .select({ id: tenants.id, name: tenants.name, level: tenants.level, status: tenants.status })
      .from(tenants)
      .where(and(eq(tenants.id, targetTenantId), inSubtree(tenants.id, real.tenantId)))
      .limit(1);
    if (!target || target.status !== "active" || (target.level !== "distributor" && target.level !== "msp")) {
      return null;
    }
    return {
      userId: real.userId,
      tenantId: target.id,
      tenantName: target.name,
      level: target.level,
      role: real.role,
      viewedFrom: { tenantId: real.tenantId, tenantName: real.tenantName },
    };
  });
}

/** Names from the provider down to the actor's tenant, for the breadcrumb. */
export async function tenantPath(actor: Actor): Promise<string[]> {
  return withTenant(actor.tenantId, async (tx) => {
    const rows = await tx
      .select({ name: tenants.name, level: tenants.level })
      .from(tenantAncestors)
      .innerJoin(tenants, eq(tenants.id, tenantAncestors.ancestorId))
      .where(eq(tenantAncestors.descendantId, actor.tenantId))
      .orderBy(sql`${tenantAncestors.depth} desc`);
    return rows.filter((r) => r.level !== "platform").map((r) => r.name);
  });
}

/** Ids of the tenant itself and every tenant beneath it. */
export async function visibleTenantIds(actor: Actor): Promise<string[]> {
  return withTenant(actor.tenantId, async (tx) => {
    const rows = await tx
      .select({ id: tenantAncestors.descendantId })
      .from(tenantAncestors)
      .where(eq(tenantAncestors.ancestorId, actor.tenantId))
      .orderBy(asc(tenantAncestors.depth));
    return rows.map((r) => r.id);
  });
}

/** True when the target is the actor's own tenant or beneath it. */
export async function canAccessTenant(
  actor: Actor,
  targetTenantId: string,
): Promise<boolean> {
  return withTenant(actor.tenantId, async (tx) => {
    const rows = await tx
      .select({ id: tenantAncestors.descendantId })
      .from(tenantAncestors)
      .where(
        and(
          eq(tenantAncestors.ancestorId, actor.tenantId),
          eq(tenantAncestors.descendantId, targetTenantId),
        ),
      )
      .limit(1);
    return rows.length > 0;
  });
}

/** Throws unless the actor may act on the target. Call at the top of every server action. */
export async function assertCanAccessTenant(
  actor: Actor,
  targetTenantId: string,
): Promise<void> {
  if (!(await canAccessTenant(actor, targetTenantId))) {
    throw new Error("Not allowed: tenant is outside your part of the tree.");
  }
}

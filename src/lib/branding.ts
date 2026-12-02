import { and, eq } from "drizzle-orm";
import { settings, tenantAncestors, tenants } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { type Actor, withTenant } from "@/lib/tenancy";
import { parseHexColour, UserError } from "@/lib/validation";

/**
 * Branding with inherit / override / lock.
 * - No setting on a tenant: it inherits from the nearest tenant above that has one.
 * - "override": applies to this tenant and everything beneath it, unless...
 * - "locked": a higher tenant's locked value wins over anything set beneath it.
 */

export const DEFAULT_ACCENT = "#0a7d62";
const ACCENT_KEY = "theme.accent";

export type ResolvedSetting = {
  value: string;
  /** Tenant the value comes from, or null for the built-in default. */
  sourceName: string | null;
  sourceIsSelf: boolean;
  /** A tenant above has locked this setting, so this tenant cannot change it. */
  lockedAbove: boolean;
  /** This tenant has locked its own value for everything beneath it. */
  lockedHere: boolean;
};

/** Resolves a setting for one tenant from its chain of ancestors. */
async function resolve(tenantId: string, actorTenantId: string, key: string): Promise<ResolvedSetting> {
  const rows = await withTenant(actorTenantId, (tx) =>
    tx
      .select({
        tenantId: settings.tenantId,
        name: tenants.name,
        value: settings.value,
        state: settings.state,
        depth: tenantAncestors.depth,
      })
      .from(tenantAncestors)
      .innerJoin(settings, and(eq(settings.tenantId, tenantAncestors.ancestorId), eq(settings.key, key)))
      .innerJoin(tenants, eq(tenants.id, tenantAncestors.ancestorId))
      .where(eq(tenantAncestors.descendantId, tenantId)),
  );

  // Topmost lock above this tenant wins; otherwise the nearest value.
  const lockedAboveRow = rows
    .filter((r) => r.state === "locked" && r.depth > 0)
    .sort((a, b) => b.depth - a.depth)[0];
  const nearest = [...rows].sort((a, b) => a.depth - b.depth)[0];
  const chosen = lockedAboveRow ?? nearest;
  const own = rows.find((r) => r.depth === 0);

  const value = chosen && typeof chosen.value === "string" ? chosen.value : DEFAULT_ACCENT;
  // Values are validated on the way in; check again on the way out, because this
  // ends up in a style attribute.
  const safe = /^#[0-9a-f]{6}$/.test(value) ? value : DEFAULT_ACCENT;
  return {
    value: safe,
    sourceName: chosen?.name ?? null,
    sourceIsSelf: chosen?.depth === 0,
    lockedAbove: Boolean(lockedAboveRow),
    lockedHere: own?.state === "locked",
  };
}

/** The accent colour for any tenant the actor can see (e.g. a customer, for its learners and emails). */
export async function resolveAccentFor(actorTenantId: string, tenantId: string): Promise<string> {
  return (await resolve(tenantId, actorTenantId, ACCENT_KEY)).value;
}

/** The accent colour the actor's screens use. */
export async function resolveAccent(actor: Actor): Promise<ResolvedSetting> {
  return resolve(actor.tenantId, actor.tenantId, ACCENT_KEY);
}

/** Sets the actor's own accent colour; optionally locks it for everything beneath. */
export async function setAccent(actor: Actor, rawColour: string, lock: boolean): Promise<void> {
  const colour = parseHexColour(rawColour);
  const current = await resolveAccent(actor);
  if (current.lockedAbove) {
    throw new UserError(`${current.sourceName ?? "A higher level"} has locked the brand colour.`);
  }
  await withTenant(actor.tenantId, async (tx) => {
    const state = lock ? ("locked" as const) : ("override" as const);
    await tx
      .insert(settings)
      .values({ tenantId: actor.tenantId, key: ACCENT_KEY, value: colour, state })
      .onConflictDoUpdate({
        target: [settings.tenantId, settings.key],
        set: { value: colour, state, updatedAt: new Date() },
      });
    await recordAudit(tx, actor, actor.tenantId, "branding.accent.set", {
      from: current.value,
      to: colour,
      locked: lock,
    });
  });
}

/** Removes the actor's own accent colour so it inherits from above again. */
export async function inheritAccent(actor: Actor): Promise<void> {
  const current = await resolveAccent(actor);
  await withTenant(actor.tenantId, async (tx) => {
    await tx
      .delete(settings)
      .where(and(eq(settings.tenantId, actor.tenantId), eq(settings.key, ACCENT_KEY)));
    await recordAudit(tx, actor, actor.tenantId, "branding.accent.inherited", {
      from: current.value,
    });
  });
}

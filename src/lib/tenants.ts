import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auditLog, licences, tenants, users } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { type Actor, inSubtree, type TenantLevel, withTenant } from "@/lib/tenancy";
import { UserError } from "@/lib/validation";

/**
 * Creating and changing tenants. Every function here:
 * - runs inside withTenant(), so row-level security applies;
 * - re-checks on the server that the target is inside the actor's subtree;
 * - writes an audit entry in the same transaction.
 */

const PRODUCT = "training";

/** Which levels may sit directly beneath which. Customers only ever sit under an MSP. */
export const childLevels: Record<TenantLevel, TenantLevel[]> = {
  platform: ["provider"],
  provider: ["distributor", "msp"],
  distributor: ["msp"],
  msp: ["customer"],
  customer: [],
};

export const levelLabel: Record<TenantLevel, string> = {
  platform: "Platform",
  provider: "Provider",
  distributor: "Distributor",
  msp: "MSP",
  customer: "Customer",
};

export type LicenceChoice = "trial30" | "trial14" | "nfr" | "paid" | "suspended";
export const licenceChoices: readonly LicenceChoice[] = [
  "trial30",
  "trial14",
  "nfr",
  "paid",
  "suspended",
];

function licenceValues(choice: LicenceChoice) {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (days: number) => iso(new Date(today.getTime() + days * 86_400_000));
  switch (choice) {
    case "trial30":
      return { state: "trial" as const, startsOn: iso(today), endsOn: plus(30) };
    case "trial14":
      return { state: "trial" as const, startsOn: iso(today), endsOn: plus(14) };
    case "nfr":
      return { state: "nfr" as const, startsOn: iso(today), endsOn: null };
    case "paid":
      return { state: "paid" as const, startsOn: iso(today), endsOn: null };
    case "suspended":
      return { state: "suspended" as const, startsOn: iso(today), endsOn: iso(today) };
  }
}

export type TenantOption = { id: string; name: string; level: TenantLevel };

/** Tenants in the actor's subtree (including itself) that may hold a child of the given level. */
export async function possibleParents(actor: Actor, childLevel: TenantLevel): Promise<TenantOption[]> {
  const parentLevels = (Object.keys(childLevels) as TenantLevel[]).filter((l) =>
    childLevels[l].includes(childLevel),
  );
  if (parentLevels.length === 0) return [];
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({ id: tenants.id, name: tenants.name, level: tenants.level })
      .from(tenants)
      .where(
        and(
          inArray(tenants.level, parentLevels),
          eq(tenants.status, "active"),
          inSubtree(tenants.id, actor.tenantId),
        ),
      )
      .orderBy(asc(tenants.name)),
  );
}

/** Creates a distributor, MSP or customer beneath the actor. Returns the new id. */
export async function createTenant(
  actor: Actor,
  input: { parentId: string; level: TenantLevel; name: string; licence?: LicenceChoice },
): Promise<string> {
  if (input.level === "platform" || input.level === "provider") {
    throw new UserError("That kind of organisation cannot be created here.");
  }
  if (input.level === "customer" && !input.licence) {
    throw new UserError("Choose a licence for the customer.");
  }

  return withTenant(actor.tenantId, async (tx) => {
    const [parent] = await tx
      .select({ id: tenants.id, level: tenants.level, status: tenants.status })
      .from(tenants)
      .where(and(eq(tenants.id, input.parentId), inSubtree(tenants.id, actor.tenantId)))
      .limit(1);
    if (!parent || parent.status !== "active") {
      throw new UserError("That parent organisation was not found.");
    }
    if (!childLevels[parent.level].includes(input.level)) {
      throw new UserError(
        `A ${levelLabel[input.level]} cannot be added under a ${levelLabel[parent.level]}.`,
      );
    }

    const [created] = await tx
      .insert(tenants)
      .values({ parentId: parent.id, level: input.level, name: input.name })
      .returning({ id: tenants.id });
    if (!created) throw new Error("Tenant insert returned nothing");

    if (input.level === "customer" && input.licence) {
      await tx.insert(licences).values({
        tenantId: created.id,
        product: PRODUCT,
        ...licenceValues(input.licence),
      });
    }

    await recordAudit(tx, actor, created.id, "tenant.created", {
      name: input.name,
      level: input.level,
      parentId: parent.id,
      licence: input.licence ?? null,
    });
    return created.id;
  });
}

export type CustomerDetail = {
  id: string;
  name: string;
  status: (typeof tenants.$inferSelect)["status"];
  partnerName: string | null;
  licence: (typeof licences.$inferSelect)["state"] | null;
  licenceStartsOn: string | null;
  licenceEndsOn: string | null;
  createdAt: Date;
};

/** One customer beneath the actor, or null if it is not a customer the actor can see. */
export async function getCustomer(actor: Actor, id: string): Promise<CustomerDetail | null> {
  const partner = alias(tenants, "partner");
  return withTenant(actor.tenantId, async (tx) => {
    const [row] = await tx
      .select({
        id: tenants.id,
        name: tenants.name,
        status: tenants.status,
        partnerName: partner.name,
        licence: licences.state,
        licenceStartsOn: licences.startsOn,
        licenceEndsOn: licences.endsOn,
        createdAt: tenants.createdAt,
      })
      .from(tenants)
      .leftJoin(partner, eq(partner.id, tenants.parentId))
      .leftJoin(licences, and(eq(licences.tenantId, tenants.id), eq(licences.product, PRODUCT)))
      .where(
        and(
          eq(tenants.id, id),
          eq(tenants.level, "customer"),
          inSubtree(tenants.id, actor.tenantId),
        ),
      )
      .limit(1);
    return row ?? null;
  });
}

/** Changes a customer's training licence. The customer must be strictly beneath the actor. */
export async function setLicence(actor: Actor, customerId: string, choice: LicenceChoice): Promise<void> {
  if (customerId === actor.tenantId) {
    throw new UserError("You cannot change your own organisation's licence.");
  }
  await withTenant(actor.tenantId, async (tx) => {
    const [customer] = await tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(
        and(
          eq(tenants.id, customerId),
          eq(tenants.level, "customer"),
          ne(tenants.id, actor.tenantId),
          inSubtree(tenants.id, actor.tenantId),
        ),
      )
      .limit(1);
    if (!customer) throw new UserError("That customer was not found.");

    const [before] = await tx
      .select({ state: licences.state, endsOn: licences.endsOn })
      .from(licences)
      .where(and(eq(licences.tenantId, customerId), eq(licences.product, PRODUCT)))
      .limit(1);

    const values = licenceValues(choice);
    await tx
      .insert(licences)
      .values({ tenantId: customerId, product: PRODUCT, ...values })
      .onConflictDoUpdate({
        target: [licences.tenantId, licences.product],
        set: values,
      });

    await recordAudit(tx, actor, customerId, "licence.changed", {
      product: PRODUCT,
      from: before?.state ?? null,
      to: values.state,
      endsOn: values.endsOn,
    });
  });
}

export type PartnerRow = {
  id: string;
  name: string;
  level: TenantLevel;
  parentName: string | null;
  customers: number;
};

/** Distributors and MSPs beneath the actor, with how many customers sit under each. */
export async function listPartners(actor: Actor): Promise<PartnerRow[]> {
  const parent = alias(tenants, "parent");
  return withTenant(actor.tenantId, async (tx) => {
    const rows = await tx
      .select({
        id: tenants.id,
        name: tenants.name,
        level: tenants.level,
        parentName: parent.name,
        customers: sql<number>`(
          select count(*)::int from tenant_ancestors a
          join tenants c on c.id = a.descendant_id
          where a.ancestor_id = ${tenants.id} and c.level = 'customer'
        )`,
      })
      .from(tenants)
      .leftJoin(parent, eq(parent.id, tenants.parentId))
      .where(
        and(
          inArray(tenants.level, ["distributor", "msp"]),
          ne(tenants.id, actor.tenantId),
          inSubtree(tenants.id, actor.tenantId),
        ),
      )
      .orderBy(asc(tenants.level), asc(tenants.name));
    return rows;
  });
}

export type AuditRow = {
  id: string;
  action: string;
  actorName: string | null;
  detail: unknown;
  createdAt: Date;
};

/** Most recent audit entries about one tenant the actor can see. */
export async function recentAudit(actor: Actor, targetTenantId: string, limit = 20): Promise<AuditRow[]> {
  return withTenant(actor.tenantId, (tx) =>
    tx
      .select({
        id: auditLog.id,
        action: auditLog.action,
        actorName: users.name,
        detail: auditLog.detail,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorUserId))
      .where(
        and(
          eq(auditLog.targetTenantId, targetTenantId),
          inSubtree(auditLog.targetTenantId, actor.tenantId),
        ),
      )
      .orderBy(desc(auditLog.createdAt))
      .limit(limit),
  );
}

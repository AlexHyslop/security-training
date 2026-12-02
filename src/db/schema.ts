import {
  type AnyPgColumn,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Tenant tree: platform -> provider (Spambrella) -> distributor -> msp -> customer.
 * Every other table carries a tenant_id and is only ever read through src/lib/tenancy.ts.
 */
export const tenantLevel = pgEnum("tenant_level", [
  "platform",
  "provider",
  "distributor",
  "msp",
  "customer",
]);

export const tenantStatus = pgEnum("tenant_status", ["active", "suspended"]);

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id").references((): AnyPgColumn => tenants.id),
    level: tenantLevel("level").notNull(),
    name: text("name").notNull(),
    status: tenantStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("tenants_parent_idx").on(t.parentId)],
);

/**
 * One row per (ancestor, descendant) pair, including each tenant paired with itself
 * at depth 0. "Everything under this MSP" is a single indexed lookup.
 */
export const tenantAncestors = pgTable(
  "tenant_ancestors",
  {
    ancestorId: uuid("ancestor_id")
      .notNull()
      .references(() => tenants.id),
    descendantId: uuid("descendant_id")
      .notNull()
      .references(() => tenants.id),
    depth: integer("depth").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.ancestorId, t.descendantId] }),
    index("tenant_ancestors_descendant_idx").on(t.descendantId),
  ],
);

export const memberRole = pgEnum("member_role", ["admin", "technician"]);

/** Links a signed-in admin user to the tenant they work at. user_id comes from the auth tables (added next). */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    userId: text("user_id").notNull(),
    role: memberRole("role").notNull().default("admin"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("memberships_tenant_user_idx").on(t.tenantId, t.userId)],
);

export const licenceState = pgEnum("licence_state", [
  "trial",
  "nfr",
  "paid",
  "suspended",
]);

/** A product switched on for a customer. "training" is the first product. */
export const licences = pgTable(
  "licences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    product: text("product").notNull(),
    state: licenceState("state").notNull().default("trial"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
  },
  (t) => [uniqueIndex("licences_tenant_product_idx").on(t.tenantId, t.product)],
);

/** Active users counted on the 1st of each month; the basis for the usage statement. */
export const usageSnapshots = pgTable(
  "usage_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    product: text("product").notNull(),
    month: date("month").notNull(),
    activeUsers: integer("active_users").notNull(),
  },
  (t) => [
    uniqueIndex("usage_tenant_product_month_idx").on(
      t.tenantId,
      t.product,
      t.month,
    ),
  ],
);

export const settingState = pgEnum("setting_state", ["override", "locked"]);

/**
 * Inherit / override / lock. No row means "inherit from the nearest ancestor that has one".
 * Branding (logo, accent colour, sender name) is stored here under "theme.*" keys.
 */
export const settings = pgTable(
  "settings",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    state: settingState("state").notNull().default("override"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.key] })],
);

/** Every change made on a tenant's behalf, including "view as" actions. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: text("actor_user_id").notNull(),
    actorTenantId: uuid("actor_tenant_id")
      .notNull()
      .references(() => tenants.id),
    targetTenantId: uuid("target_tenant_id")
      .notNull()
      .references(() => tenants.id),
    action: text("action").notNull(),
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("audit_target_idx").on(t.targetTenantId, t.createdAt)],
);

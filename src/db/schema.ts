import {
  type AnyPgColumn,
  bigint,
  boolean,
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

/*
 * Admin sign-in tables, in the shape Better Auth expects (usePlural: true).
 * Learners never get rows here; they use signed links.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

/** Authenticator-app (TOTP) secrets and backup codes, in the shape Better Auth's two-factor plugin expects. */
export const twoFactors = pgTable(
  "two_factors",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    verified: boolean("verified").notNull().default(true),
    failedVerificationCount: integer("failed_verification_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [index("two_factors_user_idx").on(t.userId)],
);

/**
 * Security log for sign-in activity: successes, failures, sign-outs. Not tenant data:
 * written by the app as the database owner and not readable by app_runtime.
 * Failed attempts for unknown addresses are recorded too, so there is no tenant id.
 */
export const authEvents = pgTable(
  "auth_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    event: text("event").notNull(),
    userId: text("user_id"),
    email: text("email"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("auth_events_created_idx").on(t.createdAt),
    index("auth_events_user_idx").on(t.userId),
  ],
);

/** Sign-in attempt counters, shared by every server instance (Better Auth rate limiting). */
export const rateLimits = pgTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const memberRole = pgEnum("member_role", ["admin", "technician"]);

/** Links a signed-in admin user to the tenant they work at. */
export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("admin"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("memberships_tenant_user_idx").on(t.tenantId, t.userId)],
);

/**
 * Invitations to join a tenant as an admin. Only a SHA-256 hash of the token is stored;
 * the link itself is shown once to the person who sent it. Single use, expires.
 */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    email: text("email").notNull(),
    role: memberRole("role").notNull().default("admin"),
    tokenHash: text("token_hash").notNull().unique(),
    invitedBy: text("invited_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("invitations_tenant_idx").on(t.tenantId)],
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

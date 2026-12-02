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
    licenceState: licenceState("licence_state"),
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

/* ------------------------------------------------------------------ */
/* Training (phase 1)                                                 */
/* ------------------------------------------------------------------ */

export const courseStatus = pgEnum("course_status", ["draft", "published"]);

/**
 * Courses belong to the tenant that made them and are inherited downwards: a course
 * owned by the provider is available to every customer beneath it. Row-level security
 * lets a tenant read courses owned by itself, beneath it or above it, never sideways.
 */
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    minutes: integer("minutes").notNull().default(10),
    passMark: integer("pass_mark").notNull().default(80),
    status: courseStatus("status").notNull().default("published"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("courses_owner_idx").on(t.ownerTenantId)],
);

export const courseModules = pgTable(
  "course_modules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
  },
  (t) => [uniqueIndex("course_modules_course_position_idx").on(t.courseId, t.position)],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    position: integer("position").notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options").notNull(),
    correctIndex: integer("correct_index").notNull(),
    explanation: text("explanation").notNull().default(""),
  },
  (t) => [uniqueIndex("quiz_questions_course_position_idx").on(t.courseId, t.position)],
);

export const learnerStatus = pgEnum("learner_status", ["active", "archived"]);

/** A customer's staff member who takes training. No account: they use signed links. */
export const learners = pgTable(
  "learners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    email: text("email").notNull(),
    name: text("name").notNull(),
    department: text("department").notNull().default(""),
    status: learnerStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("learners_tenant_email_idx").on(t.tenantId, t.email)],
);

export const assignmentKind = pgEnum("assignment_kind", ["standard", "follow_up"]);

/**
 * A course given to a customer. "standard": everyone, including people added later.
 * "follow_up": only people who clicked a phishing simulation.
 */
export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id),
    dueOn: date("due_on"),
    kind: assignmentKind("kind").notNull().default("standard"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("assignments_tenant_course_idx").on(t.tenantId, t.courseId)],
);

export const enrolmentStatus = pgEnum("enrolment_status", [
  "not_started",
  "in_progress",
  "completed",
]);

/** One learner's progress on one assignment. */
export const enrolments = pgTable(
  "enrolments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    status: enrolmentStatus("status").notNull().default("not_started"),
    modulesDone: integer("modules_done").notNull().default(0),
    bestScore: integer("best_score"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    certificateCode: text("certificate_code").unique(),
    lastRemindedAt: timestamp("last_reminded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("enrolments_assignment_learner_idx").on(t.assignmentId, t.learnerId),
    index("enrolments_learner_idx").on(t.learnerId),
    index("enrolments_tenant_idx").on(t.tenantId),
  ],
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    answers: jsonb("answers").notNull(),
    score: integer("score").notNull(),
    passed: boolean("passed").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("quiz_attempts_enrolment_idx").on(t.enrolmentId)],
);

/**
 * Learner access links. Only a SHA-256 hash of the token is stored; links expire.
 * Opening one sets a short-lived signed cookie, so the token is not carried around.
 */
export const learnerLinks = pgTable(
  "learner_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("learner_links_learner_idx").on(t.learnerId)],
);

/* ------------------------------------------------------------------ */
/* Programmes (phase 2)                                               */
/* ------------------------------------------------------------------ */

/** A 12-month plan of courses. Inherited downwards like courses. */
export const programmes = pgTable(
  "programmes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("programmes_owner_idx").on(t.ownerTenantId)],
);

/** One course in a programme, delivered in month 0–11 after the programme starts. */
export const programmeItems = pgTable(
  "programme_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    programmeId: uuid("programme_id")
      .notNull()
      .references(() => programmes.id, { onDelete: "cascade" }),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id),
    monthOffset: integer("month_offset").notNull(),
  },
  (t) => [uniqueIndex("programme_items_programme_course_idx").on(t.programmeId, t.courseId)],
);

/** A programme running at a customer. Courses are assigned as their month arrives. */
export const customerProgrammes = pgTable(
  "customer_programmes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    programmeId: uuid("programme_id")
      .notNull()
      .references(() => programmes.id),
    startsOn: date("starts_on").notNull(),
    appliedBy: text("applied_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("customer_programmes_tenant_programme_idx").on(t.tenantId, t.programmeId)],
);

/* ------------------------------------------------------------------ */
/* Phishing simulation (phase 3)                                      */
/* ------------------------------------------------------------------ */

export const phishingLanding = pgEnum("phishing_landing", ["teach", "login"]);

/**
 * Simulated phishing emails. A library like courses: inherited downwards. Placeholder
 * templates use invented organisations only. Body placeholders: {{first_name}}, {{link}}.
 */
export const phishingTemplates = pgTable(
  "phishing_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerTenantId: uuid("owner_tenant_id")
      .notNull()
      .references(() => tenants.id),
    name: text("name").notNull(),
    difficulty: integer("difficulty").notNull().default(1),
    senderName: text("sender_name").notNull(),
    senderLocal: text("sender_local").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    landing: phishingLanding("landing").notNull().default("teach"),
    lesson: text("lesson").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("phishing_templates_owner_idx").on(t.ownerTenantId)],
);

export const campaignStatus = pgEnum("campaign_status", [
  "draft",
  "scheduled",
  "sending",
  "completed",
  "cancelled",
]);

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    name: text("name").notNull(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => phishingTemplates.id),
    followUpCourseId: uuid("follow_up_course_id").references(() => courses.id),
    status: campaignStatus("status").notNull().default("draft"),
    sendOn: date("send_on").notNull(),
    department: text("department"),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("campaigns_tenant_idx").on(t.tenantId)],
);

/** One person in a campaign. The tracking token is stored only as a SHA-256 hash. */
export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    learnerId: uuid("learner_id")
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    visitedAt: timestamp("visited_at", { withTimezone: true }),
    clickedAt: timestamp("clicked_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    scannerVisits: integer("scanner_visits").notNull().default(0),
  },
  (t) => [
    uniqueIndex("campaign_recipients_campaign_learner_idx").on(t.campaignId, t.learnerId),
    index("campaign_recipients_tenant_idx").on(t.tenantId),
  ],
);

/**
 * What happened to a simulated email: visit (any request), click (confirmed by a real
 * browser), submit (the practice form was used; nothing typed is ever sent or stored).
 * No IP addresses are kept.
 */
export const campaignEvents = pgTable(
  "campaign_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => campaignRecipients.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    isScanner: boolean("is_scanner").notNull().default(false),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("campaign_events_recipient_idx").on(t.recipientId)],
);

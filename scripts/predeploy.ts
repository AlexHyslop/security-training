/**
 * Runs before `next build` on every Vercel build (see "build" in package.json).
 *
 *   1. Schema check   – src/db/schema.ts and the committed migrations agree.
 *   2. Migrate        – applies pending migrations in drizzle/.
 *   3. Seed           – demo tenant tree (scripts/seed-demo.sql) and the first
 *                       provider admin, unless SEED_DEMO=false.
 *   4. Isolation      – scripts/isolation-check.sql (database rules) and an app-layer
 *                       check through src/lib/tenancy.ts. Any leak fails the build.
 *
 * The database password never leaves Vercel: DATABASE_URL is read from the build
 * environment. Nothing secret is logged.
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "@neondatabase/serverless";
import { hashPassword } from "better-auth/crypto";
import { getTableName, is } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

const MIGRATIONS = "drizzle";
const PROVIDER_ID = "00000000-0000-4000-8000-000000000002";

function log(message: string) {
  console.log(`[predeploy] ${message}`);
}

/** 1. Fails if the schema has changes that no committed migration contains. */
function checkSchemaMatchesMigrations() {
  const metaDir = join(MIGRATIONS, "meta");
  const journalPath = join(metaDir, "_journal.json");
  const journalBefore = readFileSync(journalPath, "utf8");
  const filesBefore = new Set(readdirSync(MIGRATIONS));
  const metaBefore = new Set(readdirSync(metaDir));

  execFileSync("npx", ["drizzle-kit", "generate", "--name", "uncommitted_schema_change"], {
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 120_000,
  });

  const added = readdirSync(MIGRATIONS).filter((f) => !filesBefore.has(f));
  if (added.length === 0) {
    log("schema check: migrations match src/db/schema.ts");
    return;
  }

  const generated = added.map((f) => readFileSync(join(MIGRATIONS, f), "utf8")).join("\n");
  // Put the folder back as it was before failing.
  for (const f of added) rmSync(join(MIGRATIONS, f), { force: true });
  for (const f of readdirSync(metaDir)) {
    if (!metaBefore.has(f)) rmSync(join(metaDir, f), { force: true });
  }
  writeFileSync(journalPath, journalBefore);
  throw new Error(
    `src/db/schema.ts has changes with no migration. Run "npm run db:generate" and commit the result.\n` +
      `drizzle-kit would generate:\n${generated}`,
  );
}

/**
 * Refuses to touch a database that holds tables this app does not own, so a
 * connection string pointing at another app's database can never be migrated,
 * seeded or mixed with this app's data.
 */
async function assertDatabaseBelongsToThisApp(pool: Pool) {
  const ours = new Set(
    Object.values(schema)
      .filter((value) => is(value, PgTable))
      .map((table) => getTableName(table as PgTable)),
  );
  const result = await pool.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  );
  const foreign = result.rows.map((r) => r.table_name).filter((t) => !ours.has(t));
  if (foreign.length > 0) {
    throw new Error(
      `This database contains ${foreign.length} tables that do not belong to this app ` +
        `(${foreign.slice(0, 8).join(", ")}${foreign.length > 8 ? ", …" : ""}). ` +
        "Refusing to migrate. Connect this project to its own database.",
    );
  }
  log("database check: only this app's tables present");
}

async function runSqlFile(pool: Pool, file: string) {
  const client = await pool.connect();
  client.on("notice", (n: { message?: string }) => log(n.message ?? ""));
  try {
    await client.query(readFileSync(file, "utf8"));
    client.release();
  } catch (error) {
    client.release(true);
    throw error;
  }
}

/** The first provider admin, from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in Vercel. */
async function seedAdmin(pool: Pool) {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    log("seed: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set, so no admin account was created");
    return;
  }
  if (password.length < 12) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters.");
  }

  const existing = await pool.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
  let userId = existing.rows[0]?.id;
  if (!userId) {
    userId = randomUUID();
    const name = process.env.SEED_ADMIN_NAME?.trim() || email.split("@")[0];
    const hash = await hashPassword(password);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO users (id, name, email, email_verified) VALUES ($1, $2, $3, true)",
        [userId, name, email],
      );
      await client.query(
        "INSERT INTO accounts (id, account_id, provider_id, user_id, password) VALUES ($1, $2, 'credential', $2, $3)",
        [randomUUID(), userId, hash],
      );
      await client.query("COMMIT");
      client.release();
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      client.release(true);
      throw error;
    }
    log("seed: provider admin account created");
  } else {
    log("seed: provider admin account already exists (password not changed)");
  }

  await pool.query(
    "INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, 'admin') ON CONFLICT (tenant_id, user_id) DO NOTHING",
    [PROVIDER_ID, userId],
  );
}

/**
 * 4b. App-layer isolation: for every tenant, the Customers query must return exactly
 * the customers beneath it, and access checks must refuse anything outside it.
 */
async function checkAppLayer(pool: Pool) {
  const { listCustomers } = await import("../src/lib/customers");
  const { canAccessTenant, viewAsActor } = await import("../src/lib/tenancy");
  const { listLearners } = await import("../src/lib/training");

  const tenantRows = await pool.query<{ id: string; name: string; level: string }>(
    "SELECT id, name, level FROM tenants",
  );
  const pairs = await pool.query<{ ancestor_id: string; descendant_id: string }>(
    "SELECT ancestor_id, descendant_id FROM tenant_ancestors",
  );
  const below = new Map<string, Set<string>>();
  for (const p of pairs.rows) {
    if (!below.has(p.ancestor_id)) below.set(p.ancestor_id, new Set());
    below.get(p.ancestor_id)!.add(p.descendant_id);
  }
  const levelOf = new Map(tenantRows.rows.map((t) => [t.id, t.level]));

  const failures: string[] = [];
  let checks = 0;
  for (const t of tenantRows.rows) {
    const actor = {
      userId: "isolation-check",
      tenantId: t.id,
      tenantName: t.name,
      level: t.level as never,
      role: "admin" as const,
    };
    const mine = below.get(t.id) ?? new Set<string>();
    const expected = [...mine].filter((id) => levelOf.get(id) === "customer").sort();
    const got = (await listCustomers(actor)).map((c) => c.id).sort();
    checks++;
    if (JSON.stringify(got) !== JSON.stringify(expected)) {
      failures.push(`${t.name}: Customers page lists ${got.length}, expected ${expected.length}`);
    }
    for (const other of tenantRows.rows) {
      if (other.level === "customer") {
        // Training data: the People list must open only for customers beneath the actor.
        checks++;
        let opened = false;
        try {
          await listLearners(actor, other.id);
          opened = true;
        } catch {
          opened = false;
        }
        if (opened !== mine.has(other.id)) {
          failures.push(`${t.name} → ${other.name}: people list ${opened ? "opened" : "refused"}, expected the opposite`);
        }
      }
      // "View as": only into a distributor or MSP strictly beneath.
      checks++;
      const viewed = await viewAsActor(actor, other.id);
      const shouldView =
        other.id !== t.id && mine.has(other.id) && (other.level === "distributor" || other.level === "msp");
      if (Boolean(viewed) !== shouldView) {
        failures.push(`${t.name} → ${other.name}: view as ${viewed ? "allowed" : "refused"}, expected the opposite`);
      }
      checks++;
      const allowed = await canAccessTenant(actor, other.id);
      if (allowed !== mine.has(other.id)) {
        failures.push(`${t.name} → ${other.name}: access ${allowed ? "allowed" : "refused"}, expected the opposite`);
      }
    }
  }
  if (failures.length > 0) {
    throw new Error(`App-layer isolation check failed:\n  ${failures.slice(0, 20).join("\n  ")}`);
  }
  log(`app-layer isolation check passed: ${checks} checks across ${tenantRows.rows.length} tenants`);
}

async function main() {
  if (process.env.SKIP_PREDEPLOY === "true") {
    log("skipped (SKIP_PREDEPLOY=true)");
    return;
  }

  checkSchemaMatchesMigrations();

  // Migrations prefer the direct (unpooled) connection when Vercel provides one.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    log("DATABASE_URL is not set: skipping migrations, seed and isolation check.");
    log("Connect Neon to this Vercel project to enable them.");
    return;
  }

  const pool = new Pool({ connectionString: url });
  try {
    await assertDatabaseBelongsToThisApp(pool);
    await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS });
    log("migrations applied");

    if (process.env.SEED_DEMO !== "false") {
      await runSqlFile(pool, "scripts/seed-demo.sql");
      log("seed: demo tenant tree in place");
      await seedAdmin(pool);
    }

    await runSqlFile(pool, "scripts/isolation-check.sql");
    if (process.env.DATABASE_URL) await checkAppLayer(pool);
  } finally {
    await pool.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(`[predeploy] FAILED: ${describe(error)}`);
    process.exit(1);
  });

/** Error message plus the underlying database error, which Drizzle wraps. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const parts = [error.message.split("\n")[0]];
  let cause = (error as { cause?: unknown }).cause;
  while (cause instanceof Error) {
    const pg = cause as Error & { code?: string; detail?: string; hint?: string };
    parts.push(
      `caused by: ${pg.message}${pg.code ? ` (SQLSTATE ${pg.code})` : ""}` +
        `${pg.detail ? ` – ${pg.detail}` : ""}${pg.hint ? ` – hint: ${pg.hint}` : ""}`,
    );
    cause = (cause as { cause?: unknown }).cause;
  }
  if (parts.length === 1) return error.message;
  return parts.join("\n  ");
}

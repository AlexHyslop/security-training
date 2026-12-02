import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

/**
 * One shared connection pool. The WebSocket driver (rather than HTTP) is used so
 * tenant-scoped work can run in a real transaction: src/lib/tenancy.ts switches to
 * the restricted app_runtime role for the length of each transaction.
 *
 * Created on first use so the app still builds before a database is connected.
 */
function createDb(url: string) {
  const pool = new Pool({ connectionString: url, idleTimeoutMillis: 10_000 });
  // An idle connection dropped by the server must not crash the function.
  pool.on("error", (error: Error) => {
    console.error("Database pool error:", error.message);
  });
  return drizzle({ client: pool, schema });
}

let cached: ReturnType<typeof createDb> | undefined;

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb() {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Connect the Neon database to this Vercel project.",
    );
  }
  cached = createDb(url);
  return cached;
}

export type Db = ReturnType<typeof createDb>;

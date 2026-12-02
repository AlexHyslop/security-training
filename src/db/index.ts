import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Created on first use so the app still builds before a database is connected.
 */
export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Connect the Neon database to this Vercel project.",
    );
  }
  return drizzle(neon(url), { schema });
}

export type Db = ReturnType<typeof getDb>;

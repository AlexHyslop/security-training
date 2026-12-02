import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";
import {
  accounts,
  rateLimits,
  sessions,
  users,
  verifications,
} from "@/db/schema";

/**
 * Admin sign-in (partner and customer consoles). Learners never sign in here.
 *
 * Needs BETTER_AUTH_SECRET in Vercel. BETTER_AUTH_URL is optional: without it the
 * deployment's own Vercel address is used.
 *
 * Accounts are created by invitation (later) or by the seed script; there is no
 * public sign-up.
 *
 * Sign-in goes through the HTTP route (/api/auth/*) from the browser, never through a
 * direct auth.api call, so Better Auth's rate limits and origin checks always apply.
 */

function vercelOrigins(): string[] {
  return [
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL &&
      `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
    process.env.VERCEL_BRANCH_URL && `https://${process.env.VERCEL_BRANCH_URL}`,
    process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
  ].filter((o): o is string => Boolean(o));
}

function baseURL(): string {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL
  ) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_BRANCH_URL) return `https://${process.env.VERCEL_BRANCH_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

function createAuth() {
  return betterAuth({
    appName: "Security Training",
    baseURL: baseURL(),
    trustedOrigins: [...vercelOrigins(), "http://localhost:3000"],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      usePlural: true,
      schema: { users, sessions, accounts, verifications, rateLimits },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    // Counters live in the database so every server instance shares them; an
    // in-memory limit would reset on each new function instance.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 300, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    plugins: [nextCookies()],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so `next build` does not need the database or secret. */
export function getAuth() {
  auth ??= createAuth();
  return auth;
}

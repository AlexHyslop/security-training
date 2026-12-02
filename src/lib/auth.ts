import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { getDb } from "@/db";
import { clientIp, recordAuthEvent } from "@/lib/auth-events";
import { appBaseURL } from "@/lib/base-url";
import { resolveActor } from "@/lib/tenancy";

/** Kept in step with twoFactorRequiredLevels in src/lib/session.ts. */
const TWO_FACTOR_REQUIRED = ["platform", "provider", "distributor"];
import {
  accounts,
  rateLimits,
  sessions,
  twoFactors,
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

function createAuth() {
  return betterAuth({
    appName: "Security Training",
    baseURL: appBaseURL(),
    trustedOrigins: [...vercelOrigins(), "http://localhost:3000"],
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      usePlural: true,
      schema: { users, sessions, accounts, verifications, rateLimits, twoFactors },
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
        "/two-factor/verify-totp": { window: 300, max: 5 },
        "/two-factor/verify-backup-code": { window: 300, max: 5 },
        "/two-factor/enable": { window: 300, max: 5 },
        "/two-factor/disable": { window: 300, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    // Every sign-in attempt and two-factor step, successful or not, goes to the
    // auth_events security log.
    hooks: {
      // Admins at levels that require two-factor cannot switch it off, whatever the
      // browser sends.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/two-factor/disable") return;
        const session = await getSessionFromCtx(ctx);
        if (!session) return;
        const actor = await resolveActor(session.user.id);
        if (actor && TWO_FACTOR_REQUIRED.includes(actor.level)) {
          throw new APIError("FORBIDDEN", {
            message: "Two-factor is required for your organisation and cannot be turned off.",
          });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const tracked = [
          "/sign-in/email",
          "/two-factor/verify-totp",
          "/two-factor/verify-backup-code",
          "/two-factor/disable",
        ];
        if (!tracked.includes(ctx.path)) return;
        const headers = ctx.headers;
        const signedIn = ctx.context.session?.user;
        const base = {
          email:
            typeof ctx.body?.email === "string" ? ctx.body.email : (signedIn?.email ?? null),
          ipAddress: clientIp(headers),
          userAgent: headers?.get("user-agent") ?? null,
        };
        const failed = ctx.context.returned instanceof APIError;
        // newSession is null during a two-factor challenge, so always null-check it.
        const session = ctx.context.newSession;

        if (ctx.path === "/sign-in/email") {
          if (failed) await recordAuthEvent({ ...base, event: "sign_in_failed" });
          else if (session) await recordAuthEvent({ ...base, event: "sign_in", userId: session.user.id });
          else await recordAuthEvent({ ...base, event: "sign_in_two_factor_challenge" });
          return;
        }
        if (ctx.path === "/two-factor/disable") {
          if (!failed) await recordAuthEvent({ ...base, event: "two_factor_disabled", userId: signedIn?.id });
          return;
        }
        // verify-totp / verify-backup-code: either completing sign-in or confirming setup.
        if (failed) {
          await recordAuthEvent({ ...base, event: "two_factor_failed", userId: signedIn?.id });
        } else if (session) {
          await recordAuthEvent({
            ...base,
            email: base.email ?? session.user.email,
            event: ctx.path.endsWith("backup-code") ? "sign_in_backup_code" : "sign_in",
            userId: session.user.id,
          });
        } else if (signedIn) {
          await recordAuthEvent({ ...base, event: "two_factor_enabled", userId: signedIn.id });
        }
      }),
    },
    plugins: [
      twoFactor({ issuer: "Security Training" }),
      // Must stay last.
      nextCookies(),
    ],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so `next build` does not need the database or secret. */
export function getAuth() {
  auth ??= createAuth();
  return auth;
}

# Security

This app holds MSPs' customer lists, their staff's names and emails, training
records and phishing-simulation results. A leak between tenants or a takeover of
a partner account would be serious for Spambrella and its partners. **Security is a
requirement of every change, not a later phase.**

## Rules for every change

1. **Tenant isolation.** All tenant data is read and written through
   `src/lib/tenancy.ts`: inside `withTenant()` and filtered with `inSubtree()`.
   Postgres row-level security (`drizzle/0001_tenant_rules.sql`) enforces the same
   rule as a second line. Every new tenant-owned table gets a `tenant_id`, row-level
   security, a policy, grants to `app_runtime`, and a line in
   `scripts/isolation-check.sql` in the same change.
2. **Check access on the server, every time.** Every page, layout, route handler and
   server action calls `requireActor()`, and `assertCanAccessTenant()` before acting
   on a tenant id that came from the browser. Never trust ids, roles or levels sent
   by the client.
3. **No secrets in code, logs, chat or the repository.** Secrets live in Vercel
   environment variables only. Never log passwords, tokens, session cookies, signed
   links or connection strings.
4. **Validate all input** at the server boundary (type, length, format) before it
   touches the database. Use Drizzle's query builder or parameterised `sql`
   templates; never build SQL by joining strings.
5. **Least privilege.** The app's tenant-scoped work runs as `app_runtime`, which has
   no login and cannot bypass row-level security. New grants are explicit.
6. **Record who did what.** Any change made on a tenant's behalf, any "view as", and
   any change to users, roles, licences or branding writes an `audit_log` entry.
7. **Learner and phishing data.** Learner links are signed, expire and identify one
   assignment only. Nothing typed into a phishing landing page is stored. Simulation
   mail stays separate from all other mail.
8. **Dependencies.** Add a package only when needed, from a well-known maintainer,
   at a current version. Check for advisories when upgrading.
9. **Errors.** Users see plain messages; stack traces and database errors stay in the
   server logs.
10. **UK data.** Nothing that holds personal data is added in a region outside the UK
    without it being written down in the build plan first.

## Checklist for each pull request

- [ ] New or changed queries go through `withTenant()` / `inSubtree()`
- [ ] New tenant-owned tables have row-level security, policies, grants and isolation checks
- [ ] Every new page, route and server action calls `requireActor()`
- [ ] Ids from the browser are checked with `assertCanAccessTenant()`
- [ ] Input is validated on the server
- [ ] No secrets or personal data in code, logs or test fixtures
- [ ] Changes on a tenant's behalf are written to `audit_log`
- [ ] The Vercel preview build passed (it runs the isolation check)

## What is in place (phase 0)

| Area | Control |
|---|---|
| Tenant isolation | App-layer scoping in `src/lib/tenancy.ts`; Postgres row-level security under a restricted `app_runtime` role; ancestor table maintained by a database trigger; moving a tenant between parents is refused |
| Isolation testing | `scripts/isolation-check.sql` (reads, writes, sideways, upwards, no-tenant) and an app-layer check run on every Vercel build; a failure stops the deploy. Verified to catch deliberately broken policies |
| Sign-in | Better Auth; passwords hashed with scrypt; minimum 12 characters; no public sign-up; sign-in rate limit of 5 attempts per 5 minutes, stored in the database so it holds across server instances; secure, HTTP-only session cookies; origin checks |
| Sign-in log | Every sign-in, failed sign-in and sign-out is written to `auth_events` (email, IP, browser). The runtime role cannot read it; the isolation check confirms that on every build |
| Audit trail | Creating organisations, changing licences and changing branding each write an `audit_log` entry in the same transaction as the change; row-level security only accepts entries written as the actor's own tenant about a tenant it can see |
| Input | All server actions validate input on the server (`src/lib/validation.ts`): ids must be UUIDs, names 2–120 characters without control characters, colours strictly `#rrggbb`; unexpected errors are logged and shown to users as a generic message |
| Headers | Content Security Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, permissions policy; `X-Powered-By` removed |
| Database ownership | The build refuses to migrate a database containing tables this app does not own, so it can never write into another app's database |
| Secrets | Database credentials only in Vercel; migrations run in the Vercel build; first admin password set as a Vercel variable, never in code or chat |

## Still to do (tracked in the build plan)

| When | Item |
|---|---|
| Phase 0 | Two-factor authentication for all admin accounts (required for provider and distributor admins) |
| Phase 0 | Invitations with single-use, expiring links; no shared accounts |
| Phase 0 | Vercel Deployment Protection on preview deployments; GitHub secret scanning and Dependabot alerts on the repository |
| Phase 0 | Session list and "sign out everywhere"; sessions revoked when a user is removed |
| Phase 1 | Signed, expiring learner links; CSV import validation and size limits; upload type checks for logos |
| Phase 1 | Nonce-based Content Security Policy (removes `'unsafe-inline'` for scripts) |
| Phase 3 | Mail server hardening, separate sending domains, SPF/DKIM/DMARC, scanner-click filtering; landing pages store nothing |
| Before the pilot | Independent penetration test; data processing agreement and privacy notice; backup and restore test (Neon point-in-time restore); incident response contact |

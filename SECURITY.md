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
11. **Public marketing pages** (`src/app/(site)`). Static, no sign-in, no forms, no
    third-party scripts, fonts or trackers; nothing on them collects personal data. A
    form added later needs server-side validation, rate limiting and a stated purpose.
    Pages holding a secret in their URL (invitations, learner links) never link out to
    other pages, so the secret cannot travel in a Referer header.
12. **Phishing practice pages** (`src/app/p`) never use the product's own name, logo or
    styling.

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
| Two-factor | Authenticator-app codes (TOTP) with single-use backup codes. Required for platform, provider and distributor admins: they cannot use any console page or action until it is on, and switching it off is refused on the server. Code checks are rate limited (5 per 5 minutes) and every attempt is logged. QR codes are drawn in the browser so the secret never goes to a third party. Secrets are stored encrypted by Better Auth in `two_factors`, which the runtime role cannot read |
| Removing people | Admins can remove a member of their own organisation or one beneath (never themselves). Their sessions are deleted at the same moment; if it was their only organisation the account, password and two-factor data are deleted too. Audited |
| Invitations | Admin accounts are created only by invitation (or the first-admin seed). Links carry 32 random bytes; only a SHA-256 hash is stored. Single use, 7-day expiry, can be withdrawn; a new invitation replaces a pending one. Accepting runs in one locked transaction and refuses an email that already has an account. Invitation pages are not indexed and send no referrer. Links are built from configuration, never from the request's Host header |
| Training data | Learners, assignments, progress, quiz attempts and access links are tenant rows under row-level security. Database triggers also refuse any row that would link two customers' training together, even under the same MSP; the isolation check proves both on every build. Courses are readable from the owner's own subtree and from above (inherited), never sideways |
| Learner access | No accounts or passwords. A personal link carries 32 random bytes (only the SHA-256 hash is stored), expires after 30 days and is deleted when the person is archived. Opening it only sets an HMAC-signed, HTTP-only, 12-hour cookie limited to `/learn`, so a mail scanner following the link changes nothing. Every request re-checks the link, the person, the customer and its licence. Quiz answers are marked on the server and correct answers never reach the browser. Learner pages send no referrer and are not indexed |
| CSV | Imports: 1 MB and 2,000 rows at most, every email validated, text cleaned and length-limited. Exports: cells starting with = + - @ are neutralised against spreadsheet formula injection |
| Email | App email goes through Resend only when `RESEND_API_KEY` and `EMAIL_FROM` are set; bodies and links are never logged; all values are HTML-escaped |
| Scheduled jobs | `/api/cron/daily` runs only with the `CRON_SECRET` bearer token (constant-time comparison). It acts across all customers as the database owner, with each query limited to the rows it needs |
| Programmes | Library rows like courses (inherited down, never sideways). Database triggers refuse a programme item whose course is not available to the programme's owner, and a customer running a programme from outside its branch; the isolation check proves it |
| View as | Higher levels can step into a distributor or MSP strictly beneath them, never a sibling, a customer or upwards. The cookie (HTTP-only, SameSite=Strict, 4 hours, `/partner` only) holds just a tenant id and is re-checked against the tree on every request. Starting and stopping are audited, every change made while viewing records who was viewing, and a banner stays on screen. Two-factor follows the real admin. The build checks every pair of tenants |
| Reports | Roll-up, monthly and usage reports read through `withTenant()` with explicit subtree filters. Distributors see usage per MSP only. Monthly summary emails carry totals and a link; details stay behind sign-in |
| Phishing simulation | Campaigns, recipients and events are customer rows under row-level security; triggers refuse a campaign template or follow-up course from outside the customer's branch and any recipient or event that would mix customers (proved by the isolation check). Tracking tokens: 32 random bytes, SHA-256 hash stored. A visit is only a click once a real browser interacts; known mail scanners are counted separately and never trigger follow-up training. The practice sign-in form has no field names and is never submitted: nothing typed is sent or stored, only that the form was used. No IP addresses are kept. Templates use invented senders only, never real brands. Simulation mail goes only through our own mail server (HTTPS API key in Vercel), never through the app email service |
| Headers | Content Security Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy, permissions policy; `X-Powered-By` removed |
| Database ownership | The build refuses to migrate a database containing tables this app does not own, so it can never write into another app's database |
| Secrets | Database credentials only in Vercel; migrations run in the Vercel build; first admin password set as a Vercel variable, never in code or chat |

## Still to do (tracked in the build plan)

| When | Item |
|---|---|
| When email is set up | Invitations are then emailed automatically (built; switches on with `RESEND_API_KEY`) |
| Phase 0 | Vercel Deployment Protection on preview deployments; GitHub secret scanning and Dependabot alerts on the repository |
| Phase 0 | Session list and "sign out everywhere"; sessions revoked when a user is removed |
| Phase 1 | Signed, expiring learner links; CSV import validation and size limits; upload type checks for logos |
| Phase 1 | Nonce-based Content Security Policy (removes `'unsafe-inline'` for scripts) |
| Phase 3 | Mail server hardening (UK host, dedicated IPs, Postal kept patched, API key only), separate sending domains with SPF/DKIM/DMARC; review the scanner list against real traffic during the first test campaigns |
| Before the pilot | Independent penetration test; data processing agreement and privacy notice; backup and restore test (Neon point-in-time restore); incident response contact |

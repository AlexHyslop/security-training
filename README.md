# Security Training

Security awareness and phishing training for MSPs and their customers.
One app, three surfaces: partner console, customer console, learner app.

The build plan lives in the SpamBrella project as `claude/build-plan.md`.

## Stack

- Next.js (App Router), React, TypeScript, hosted on Vercel (London region)
- Neon Postgres (London region) through the Vercel Marketplace, with Drizzle
- Tailwind CSS; the only stylesheet is `src/app/globals.css`, which holds theme tokens

## Security

Read [`SECURITY.md`](SECURITY.md) first. Every change goes through its checklist.

## What is here so far

- Tenant tree (platform → provider → distributor → MSP → customer), memberships,
  licences, usage snapshots, inherited settings, audit log (`src/db/schema.ts`)
- Tenant rules in the database: ancestor table kept by a trigger, a restricted
  `app_runtime` role and row-level security (`drizzle/0001_tenant_rules.sql`)
- Tenant visibility in one place (`src/lib/tenancy.ts`)
- Admin sign-in with Better Auth (email and password, no public sign-up, rate limited)
- Demo tenant tree and first admin (`scripts/seed-demo.sql`, `scripts/predeploy.ts`)
- Tenant-isolation check run on every build (`scripts/isolation-check.sql`)
- Partner console: Home, Customers (add customer, customer page with licence changes
  and history), Partners (add distributor or MSP), Branding (colour with inherit /
  override / lock, applied to every screen beneath)
- Sign-in security log (`auth_events`) and audit trail for every change
- Two-factor sign-in (required for platform, provider and distributor admins) and
  "Your account" page; Team page with single-use, expiring invitations (`/invite/…`)

- Training (phase 1): course library with inheritance and placeholder courses;
  per-customer People (CSV import, add, archive, personal links), Training (assign
  courses, progress, email invitations and reminders) and Report (summary, CSV,
  certificates); learner app at `/learn` reached through personal links `/l/…`
- Daily job (`/api/cron/daily`): usage snapshot, reminders, expired link clean-up

- Partner console (phase 2): programmes with a 12-month grid, apply to many customers
  (courses arrive in their month), onboarding that applies a programme to a new
  customer; "view as" for higher levels (audited); roll-up report, branded monthly
  report per customer (print to PDF), usage statement with CSV exports; monthly
  summary email to MSP admins

- Phishing simulation (phase 3, app side): placeholder templates; per-customer
  campaigns (everyone or one department, scheduled day, follow-up course for people
  who click); tracking at `/p/…` that separates real clicks from mail scanners;
  practice sign-in page that stores nothing; results and delivery checklist; sending
  through our own Postal mail server (`SIMULATION_MAIL_URL`, `SIMULATION_MAIL_KEY`,
  `SIMULATION_FROM_DOMAIN`)

Not yet: the mail server itself, invitation emails, removing members.

## Environment variables for email and the daily job

- `RESEND_API_KEY`, `EMAIL_FROM`: app email. Without them, use “Copy link”.
- `CRON_SECRET`: any long random string; Vercel sends it to the daily job.

## How a deploy works

`npm run build` runs `scripts/predeploy.ts` before `next build`:

1. checks `src/db/schema.ts` matches the committed migrations;
2. applies pending migrations from `drizzle/`;
3. seeds the demo tenant tree and the first provider admin (`SEED_DEMO=false` turns this off);
4. runs the tenant-isolation check. Any failure stops the deploy.

The database password stays in Vercel. Nothing needs to be run by hand.

## Setup (Vercel)

1. Add **Neon** from the Marketplace, region **London (aws-eu-west-2)**. Vercel then
   sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
2. Add `BETTER_AUTH_SECRET` (generate with `openssl rand -base64 32`).
3. Add `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (12+ characters) for the first
   provider admin. Remove `SEED_ADMIN_PASSWORD` after the first successful deploy.
4. Redeploy. Sign in at `/sign-in`.

See `.env.example` for every variable.

## Local development

`npm install`, `vercel env pull .env.local`, then `npm run dev`. Use a Neon branch,
not the production database.

## Tests

- `npm test`: unit tests (CSV, validation, email rendering, scanner detection,
  learner cookie signing). No database needed.
- `npm run test:db`: database tests against a local PostgreSQL 16+ superuser
  connection (`PGHOST`, `PGPORT`, `PGUSER`). Applies every migration from scratch,
  seeds twice, runs the isolation check, then breaks each rule in
  `tests/db/sabotage/` one at a time and fails if the isolation check does not catch
  it. Add a sabotage file for every new rule.
- Every Vercel build runs the isolation check against the real database.

## Rules

- Every table other than `tenants` and the sign-in tables carries a `tenant_id`.
- Tenant visibility is decided only in `src/lib/tenancy.ts`.
- Use Tailwind classes; do not add stylesheets.

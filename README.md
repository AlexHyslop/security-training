# Security Training

Security awareness and phishing training for MSPs and their customers.
One app, three surfaces: partner console, customer console, learner app.

The build plan lives in the SpamBrella project as `claude/build-plan.md`.

## Stack

- Next.js (App Router), React, TypeScript, hosted on Vercel (London region)
- Neon Postgres (London region) through the Vercel Marketplace, with Drizzle
- Tailwind CSS; the only stylesheet is `src/app/globals.css`, which holds theme tokens

## What is here so far

- Project setup and Tailwind theme tokens, with a per-tenant accent colour variable
- Database schema for the tenant tree, memberships, licences, usage snapshots,
  inherited settings and the audit log (`src/db/schema.ts`)
- The tenant visibility rules in one place (`src/lib/tenancy.ts`)
- Console shell (top bar, breadcrumb, sidebar) and two partner pages on sample data

Not yet: sign-in, real data, the customer console, the learner app.

## Setup

1. In Vercel, add **Neon** from the Marketplace to this project and choose the
   **London (aws-eu-west-2)** region. The region cannot be changed later.
   Vercel then sets `DATABASE_URL` for the project.
2. Locally: `npm install`, copy `.env.example` to `.env.local` and fill in
   `DATABASE_URL` (or run `vercel env pull .env.local`).
3. Create the tables: `npm run db:generate` then `npm run db:migrate`.
4. `npm run dev`

## Rules

- Every table other than `tenants` carries a `tenant_id`.
- Tenant visibility is decided only in `src/lib/tenancy.ts`.
- Use Tailwind classes; do not add stylesheets.

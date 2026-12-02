# Working on this repository

Read `SECURITY.md` before making any change. Security is a requirement of every
change in this app: tenant isolation, server-side access checks, no secrets in code
or chat, input validation, audit entries. Every pull request goes through the
checklist in `SECURITY.md`, and anything that weakens a control needs Alex's
explicit agreement first.

- The build plan lives in the SpamBrella claude.ai project as `claude/build-plan.md`.
- Tenant data is only read or written through `src/lib/tenancy.ts` (`withTenant`,
  `inSubtree`).
- Schema changes: edit `src/db/schema.ts`, run `npm run db:generate`, commit the
  migration. Database rules (row-level security, triggers, roles) go in hand-written
  migrations, and new tenant-owned tables get a line in `scripts/isolation-check.sql`.
- Use Tailwind classes; the only stylesheet is `src/app/globals.css`.
- Push to a branch first. The Vercel preview build runs migrations, the seed and the
  isolation check; merge to `main` only when it passes.
- In a Drizzle `sql` subquery that refers to the outer table, write the outer column
  in full (`"learners"."id"`). In single-table queries Drizzle omits the table name,
  so `${learners.id}` becomes `"id"` and silently binds to the subquery's own table.

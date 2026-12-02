-- Tenant rules that live in the database, as a second line behind src/lib/tenancy.ts.
-- Hand-written (custom) migration: Drizzle's schema file does not describe triggers,
-- roles or policies, so drizzle-kit never generates or removes anything here.

-- 1. Keep tenant_ancestors in step with tenants automatically.
CREATE FUNCTION "public"."tenants_fill_ancestors"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "public"."tenant_ancestors" ("ancestor_id", "descendant_id", "depth")
  VALUES (NEW."id", NEW."id", 0);
  IF NEW."parent_id" IS NOT NULL THEN
    INSERT INTO "public"."tenant_ancestors" ("ancestor_id", "descendant_id", "depth")
    SELECT a."ancestor_id", NEW."id", a."depth" + 1
    FROM "public"."tenant_ancestors" a
    WHERE a."descendant_id" = NEW."parent_id";
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "tenants_fill_ancestors"
AFTER INSERT ON "public"."tenants"
FOR EACH ROW EXECUTE FUNCTION "public"."tenants_fill_ancestors"();
--> statement-breakpoint
-- Moving a tenant to a new parent is not supported yet; refuse it rather than
-- leave tenant_ancestors wrong.
CREATE FUNCTION "public"."tenants_block_reparent"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."parent_id" IS DISTINCT FROM OLD."parent_id" THEN
    RAISE EXCEPTION 'Moving a tenant to a different parent is not supported';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "tenants_block_reparent"
BEFORE UPDATE OF "parent_id" ON "public"."tenants"
FOR EACH ROW EXECUTE FUNCTION "public"."tenants_block_reparent"();
--> statement-breakpoint
-- 2. A restricted role the app switches to for tenant-scoped work
--    (SET LOCAL ROLE app_runtime inside a transaction). It has no login and no
--    password; the connecting owner role is granted membership so it can switch.
--    Row-level security applies to it because it does not own the tables.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    CREATE ROLE "app_runtime" NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('GRANT "app_runtime" TO %I', current_user);
END
$$;
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "app";
--> statement-breakpoint
GRANT USAGE ON SCHEMA "public", "app" TO "app_runtime";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "public"."tenants", "public"."memberships",
  "public"."licences", "public"."usage_snapshots", "public"."settings",
  "public"."audit_log"
TO "app_runtime";
--> statement-breakpoint
-- Sign-in tables are never touched in a tenant-scoped transaction; only the
-- user names and emails are readable, for team lists.
GRANT SELECT ("id", "name", "email") ON "public"."users" TO "app_runtime";
--> statement-breakpoint
-- 3. Helpers. app.actor_tenant is set per transaction by src/lib/tenancy.ts.
CREATE FUNCTION "app"."actor_tenant"() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.actor_tenant', true), '')::uuid
$$;
--> statement-breakpoint
-- The target is the actor's own tenant or beneath it.
CREATE FUNCTION "app"."can_see"("target" uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM "public"."tenant_ancestors" a
    WHERE a."ancestor_id" = "app"."actor_tenant"() AND a."descendant_id" = "target"
  )
$$;
--> statement-breakpoint
-- The target is above the actor (for breadcrumbs and inherited settings only).
CREATE FUNCTION "app"."is_above"("target" uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM "public"."tenant_ancestors" a
    WHERE a."ancestor_id" = "target" AND a."descendant_id" = "app"."actor_tenant"()
      AND a."depth" > 0
  )
$$;
--> statement-breakpoint
-- 4. Policies. Results never move sideways: nothing here lets one branch of the
--    tree see another.
ALTER TABLE "public"."tenants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenants_read" ON "public"."tenants" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("id") OR "app"."is_above"("id") OR "app"."can_see"("parent_id"));
--> statement-breakpoint
CREATE POLICY "tenants_insert" ON "public"."tenants" FOR INSERT TO "app_runtime"
  WITH CHECK ("parent_id" IS NOT NULL AND "app"."can_see"("parent_id"));
--> statement-breakpoint
CREATE POLICY "tenants_update" ON "public"."tenants" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("id")) WITH CHECK ("app"."can_see"("id"));
--> statement-breakpoint
CREATE POLICY "tenants_delete" ON "public"."tenants" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("id") AND "id" <> "app"."actor_tenant"());
--> statement-breakpoint
-- tenant_ancestors holds ids only and is written by the trigger above (which runs
-- as the inserting role, so the runtime role needs INSERT to create tenants). It has
-- no row-level security so the helper functions can read it; the runtime role may
-- not update or delete it.
GRANT SELECT, INSERT ON "public"."tenant_ancestors" TO "app_runtime";
--> statement-breakpoint
ALTER TABLE "public"."memberships" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "memberships_all" ON "public"."memberships" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "public"."licences" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "licences_all" ON "public"."licences" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "public"."usage_snapshots" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "usage_snapshots_all" ON "public"."usage_snapshots" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "public"."settings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "settings_read" ON "public"."settings" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("tenant_id") OR "app"."is_above"("tenant_id"));
--> statement-breakpoint
CREATE POLICY "settings_insert" ON "public"."settings" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
CREATE POLICY "settings_update" ON "public"."settings" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
CREATE POLICY "settings_delete" ON "public"."settings" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "public"."audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "audit_log_read" ON "public"."audit_log" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("target_tenant_id"));
--> statement-breakpoint
CREATE POLICY "audit_log_insert" ON "public"."audit_log" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("target_tenant_id") AND "actor_tenant_id" = "app"."actor_tenant"());

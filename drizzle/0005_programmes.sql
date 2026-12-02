ALTER TABLE "usage_snapshots" ADD COLUMN "licence_state" "public"."licence_state";--> statement-breakpoint
CREATE TABLE "programmes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "programme_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"programme_id" uuid NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"month_offset" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_programmes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"programme_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"applied_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "programmes" ADD CONSTRAINT "programmes_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programme_items" ADD CONSTRAINT "programme_items_programme_id_programmes_id_fk" FOREIGN KEY ("programme_id") REFERENCES "public"."programmes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programme_items" ADD CONSTRAINT "programme_items_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programme_items" ADD CONSTRAINT "programme_items_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_programmes" ADD CONSTRAINT "customer_programmes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_programmes" ADD CONSTRAINT "customer_programmes_programme_id_programmes_id_fk" FOREIGN KEY ("programme_id") REFERENCES "public"."programmes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "programmes_owner_idx" ON "programmes" USING btree ("owner_tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "programme_items_programme_course_idx" ON "programme_items" USING btree ("programme_id","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_programmes_tenant_programme_idx" ON "customer_programmes" USING btree ("tenant_id","programme_id");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "programmes", "programme_items", "customer_programmes" TO "app_runtime";
--> statement-breakpoint
-- Programmes are a library like courses: readable from the owner's subtree and from
-- above, writable within the actor's subtree.
ALTER TABLE "programmes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "programmes_read" ON "programmes" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programmes_insert" ON "programmes" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programmes_update" ON "programmes" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programmes_delete" ON "programmes" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "programme_items" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "programme_items_read" ON "programme_items" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programme_items_insert" ON "programme_items" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programme_items_update" ON "programme_items" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "programme_items_delete" ON "programme_items" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "customer_programmes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "customer_programmes_all" ON "customer_programmes" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
-- Consistency: a programme item's course must be available to the programme's owner
-- (owned by it or above it); a customer can only run a programme owned by itself or
-- a tenant above it; months are 0–11.
CREATE FUNCTION "app"."check_programme_row"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'programme_items' THEN
    SELECT NEW."month_offset" BETWEEN 0 AND 11 AND EXISTS (
      SELECT 1 FROM "public"."programmes" p
      JOIN "public"."courses" c ON c."id" = NEW."course_id"
      JOIN "public"."tenant_ancestors" a ON a."ancestor_id" = c."owner_tenant_id" AND a."descendant_id" = p."owner_tenant_id"
      WHERE p."id" = NEW."programme_id" AND p."owner_tenant_id" = NEW."owner_tenant_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'customer_programmes' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."programmes" p
      JOIN "public"."tenant_ancestors" a ON a."ancestor_id" = p."owner_tenant_id" AND a."descendant_id" = NEW."tenant_id"
      JOIN "public"."tenants" t ON t."id" = NEW."tenant_id" AND t."level" = 'customer'
      WHERE p."id" = NEW."programme_id"
    ) INTO ok;
  END IF;
  IF NOT coalesce(ok, false) THEN
    RAISE EXCEPTION 'Programme data must stay within the tenant tree (% row rejected)', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "programme_items_check" BEFORE INSERT OR UPDATE ON "programme_items"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_programme_row"();
--> statement-breakpoint
CREATE TRIGGER "customer_programmes_check" BEFORE INSERT OR UPDATE ON "customer_programmes"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_programme_row"();

CREATE TYPE "public"."assignment_kind" AS ENUM('standard', 'follow_up');--> statement-breakpoint
CREATE TYPE "public"."phishing_landing" AS ENUM('teach', 'login');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'scheduled', 'sending', 'completed', 'cancelled');--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "kind" "public"."assignment_kind" DEFAULT 'standard' NOT NULL;--> statement-breakpoint
CREATE TABLE "phishing_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"difficulty" integer DEFAULT 1 NOT NULL,
	"sender_name" text NOT NULL,
	"sender_local" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"landing" "public"."phishing_landing" DEFAULT 'teach' NOT NULL,
	"lesson" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"template_id" uuid NOT NULL,
	"follow_up_course_id" uuid,
	"status" "public"."campaign_status" DEFAULT 'draft' NOT NULL,
	"send_on" date NOT NULL,
	"department" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "campaign_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"sent_at" timestamp with time zone,
	"visited_at" timestamp with time zone,
	"clicked_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"scanner_visits" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "campaign_recipients_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "campaign_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"type" text NOT NULL,
	"is_scanner" boolean DEFAULT false NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "phishing_templates" ADD CONSTRAINT "phishing_templates_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_template_id_phishing_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."phishing_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_follow_up_course_id_courses_id_fk" FOREIGN KEY ("follow_up_course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_recipients" ADD CONSTRAINT "campaign_recipients_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_events" ADD CONSTRAINT "campaign_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_events" ADD CONSTRAINT "campaign_events_recipient_id_campaign_recipients_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."campaign_recipients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "phishing_templates_owner_idx" ON "phishing_templates" USING btree ("owner_tenant_id");--> statement-breakpoint
CREATE INDEX "campaigns_tenant_idx" ON "campaigns" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_recipients_campaign_learner_idx" ON "campaign_recipients" USING btree ("campaign_id","learner_id");--> statement-breakpoint
CREATE INDEX "campaign_recipients_tenant_idx" ON "campaign_recipients" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "campaign_events_recipient_idx" ON "campaign_events" USING btree ("recipient_id");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "phishing_templates", "campaigns", "campaign_recipients", "campaign_events" TO "app_runtime";
--> statement-breakpoint
ALTER TABLE "phishing_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "phishing_templates_read" ON "phishing_templates" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "phishing_templates_insert" ON "phishing_templates" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "phishing_templates_update" ON "phishing_templates" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "phishing_templates_delete" ON "phishing_templates" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "campaigns_all" ON "campaigns" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "campaign_recipients" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "campaign_recipients_all" ON "campaign_recipients" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "campaign_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "campaign_events_all" ON "campaign_events" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
-- Phishing results never move sideways either: a campaign belongs to one customer,
-- uses a template and follow-up course available to it, and its recipients and events
-- belong to the same customer.
CREATE FUNCTION "app"."check_phishing_row"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'campaigns' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."tenants" t
      JOIN "public"."phishing_templates" p ON p."id" = NEW."template_id"
      JOIN "public"."tenant_ancestors" a ON a."ancestor_id" = p."owner_tenant_id" AND a."descendant_id" = t."id"
      WHERE t."id" = NEW."tenant_id" AND t."level" = 'customer'
    ) AND (
      NEW."follow_up_course_id" IS NULL OR EXISTS (
        SELECT 1 FROM "public"."courses" c
        JOIN "public"."tenant_ancestors" a ON a."ancestor_id" = c."owner_tenant_id" AND a."descendant_id" = NEW."tenant_id"
        WHERE c."id" = NEW."follow_up_course_id"
      )
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'campaign_recipients' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."campaigns" c, "public"."learners" l
      WHERE c."id" = NEW."campaign_id" AND c."tenant_id" = NEW."tenant_id"
        AND l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'campaign_events' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."campaign_recipients" r WHERE r."id" = NEW."recipient_id" AND r."tenant_id" = NEW."tenant_id"
    ) INTO ok;
  END IF;
  IF NOT coalesce(ok, false) THEN
    RAISE EXCEPTION 'Phishing data must stay within one customer (% row rejected)', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "campaigns_check" BEFORE INSERT OR UPDATE ON "campaigns"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_phishing_row"();
--> statement-breakpoint
CREATE TRIGGER "campaign_recipients_check" BEFORE INSERT OR UPDATE ON "campaign_recipients"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_phishing_row"();
--> statement-breakpoint
CREATE TRIGGER "campaign_events_check" BEFORE INSERT ON "campaign_events"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_phishing_row"();

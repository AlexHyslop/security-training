CREATE TYPE "public"."course_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."learner_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."enrolment_status" AS ENUM('not_started', 'in_progress', 'completed');--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"minutes" integer DEFAULT 10 NOT NULL,
	"pass_mark" integer DEFAULT 80 NOT NULL,
	"status" "public"."course_status" DEFAULT 'published' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"owner_tenant_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct_index" integer NOT NULL,
	"explanation" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"department" text DEFAULT '' NOT NULL,
	"status" "public"."learner_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"due_on" date,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrolments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"status" "public"."enrolment_status" DEFAULT 'not_started' NOT NULL,
	"modules_done" integer DEFAULT 0 NOT NULL,
	"best_score" integer,
	"completed_at" timestamp with time zone,
	"certificate_code" text,
	"last_reminded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrolments_certificate_code_unique" UNIQUE("certificate_code")
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"answers" jsonb NOT NULL,
	"score" integer NOT NULL,
	"passed" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "learner_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learner_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_owner_tenant_id_tenants_id_fk" FOREIGN KEY ("owner_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learners" ADD CONSTRAINT "learners_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_links" ADD CONSTRAINT "learner_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_links" ADD CONSTRAINT "learner_links_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courses_owner_idx" ON "courses" USING btree ("owner_tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_modules_course_position_idx" ON "course_modules" USING btree ("course_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "quiz_questions_course_position_idx" ON "quiz_questions" USING btree ("course_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "learners_tenant_email_idx" ON "learners" USING btree ("tenant_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_tenant_course_idx" ON "assignments" USING btree ("tenant_id","course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "enrolments_assignment_learner_idx" ON "enrolments" USING btree ("assignment_id","learner_id");--> statement-breakpoint
CREATE INDEX "enrolments_learner_idx" ON "enrolments" USING btree ("learner_id");--> statement-breakpoint
CREATE INDEX "enrolments_tenant_idx" ON "enrolments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "quiz_attempts_enrolment_idx" ON "quiz_attempts" USING btree ("enrolment_id");--> statement-breakpoint
CREATE INDEX "learner_links_learner_idx" ON "learner_links" USING btree ("learner_id");--> statement-breakpoint
-- Training rules. Library tables (courses, modules, questions) are readable from the
-- owner's own subtree and from above (inherited down); writable only within the
-- actor's subtree. Customer data tables follow the usual tenant rule.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "courses", "course_modules", "quiz_questions",
  "learners", "assignments", "enrolments", "quiz_attempts", "learner_links"
TO "app_runtime";
--> statement-breakpoint
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "courses_read" ON "courses" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "courses_write" ON "courses" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "courses_update" ON "courses" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "courses_delete" ON "courses" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "course_modules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "course_modules_read" ON "course_modules" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "course_modules_write" ON "course_modules" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "course_modules_update" ON "course_modules" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "course_modules_delete" ON "course_modules" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "quiz_questions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "quiz_questions_read" ON "quiz_questions" FOR SELECT TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id") OR "app"."is_above"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "quiz_questions_write" ON "quiz_questions" FOR INSERT TO "app_runtime"
  WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "quiz_questions_update" ON "quiz_questions" FOR UPDATE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id")) WITH CHECK ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
CREATE POLICY "quiz_questions_delete" ON "quiz_questions" FOR DELETE TO "app_runtime"
  USING ("app"."can_see"("owner_tenant_id"));
--> statement-breakpoint
ALTER TABLE "learners" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "learners_all" ON "learners" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "assignments_all" ON "assignments" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "enrolments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "enrolments_all" ON "enrolments" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "quiz_attempts_all" ON "quiz_attempts" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
ALTER TABLE "learner_links" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "learner_links_all" ON "learner_links" FOR ALL TO "app_runtime"
  USING ("app"."can_see"("tenant_id")) WITH CHECK ("app"."can_see"("tenant_id"));
--> statement-breakpoint
-- Results never move sideways, even between two customers of the same MSP: every
-- training row must belong to the same customer as the rows it points at. Checked
-- by the database on every insert and update.
CREATE FUNCTION "app"."check_training_row"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'learners' THEN
    SELECT t."level" = 'customer' INTO ok FROM "public"."tenants" t WHERE t."id" = NEW."tenant_id";
  ELSIF TG_TABLE_NAME = 'assignments' THEN
    -- The course must be owned by this customer or a tenant above it.
    SELECT EXISTS (
      SELECT 1 FROM "public"."courses" c
      JOIN "public"."tenant_ancestors" a ON a."ancestor_id" = c."owner_tenant_id" AND a."descendant_id" = NEW."tenant_id"
      JOIN "public"."tenants" t ON t."id" = NEW."tenant_id" AND t."level" = 'customer'
      WHERE c."id" = NEW."course_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'enrolments' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."learners" l, "public"."assignments" s
      WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
        AND s."id" = NEW."assignment_id" AND s."tenant_id" = NEW."tenant_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'quiz_attempts' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."enrolments" e WHERE e."id" = NEW."enrolment_id" AND e."tenant_id" = NEW."tenant_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME = 'learner_links' THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."learners" l WHERE l."id" = NEW."learner_id" AND l."tenant_id" = NEW."tenant_id"
    ) INTO ok;
  ELSIF TG_TABLE_NAME IN ('course_modules', 'quiz_questions') THEN
    SELECT EXISTS (
      SELECT 1 FROM "public"."courses" c WHERE c."id" = NEW."course_id" AND c."owner_tenant_id" = NEW."owner_tenant_id"
    ) INTO ok;
  END IF;
  IF NOT coalesce(ok, false) THEN
    RAISE EXCEPTION 'Training data must stay within one customer (% row rejected)', TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "learners_check" BEFORE INSERT OR UPDATE ON "learners"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "assignments_check" BEFORE INSERT OR UPDATE ON "assignments"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "enrolments_check" BEFORE INSERT OR UPDATE ON "enrolments"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "quiz_attempts_check" BEFORE INSERT OR UPDATE ON "quiz_attempts"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "learner_links_check" BEFORE INSERT OR UPDATE ON "learner_links"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "course_modules_check" BEFORE INSERT OR UPDATE ON "course_modules"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();
--> statement-breakpoint
CREATE TRIGGER "quiz_questions_check" BEFORE INSERT OR UPDATE ON "quiz_questions"
  FOR EACH ROW EXECUTE FUNCTION "app"."check_training_row"();

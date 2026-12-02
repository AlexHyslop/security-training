-- Tenant-isolation check, database layer. Run by scripts/predeploy.ts on every
-- Vercel build after migrations and the seed; any failure stops the deploy.
--
-- For every tenant: act as that tenant through the restricted app_runtime role
-- (exactly as the app does) and confirm it can read its own subtree, nothing
-- sideways, nothing below a sibling, and only names and settings above it.
-- Then confirm writes into another branch are refused.
-- Everything runs inside a transaction that is rolled back.

BEGIN;

DO $check$
DECLARE
  actor record;
  other record;
  tbl text;
  expected bigint;
  visible bigint;
  outside bigint;
  n bigint;
  failures text[] := '{}';
  checks int := 0;
BEGIN
  FOR actor IN SELECT "id", "name", "level" FROM "tenants" ORDER BY "level", "name" LOOP

    -- Tenant-owned tables: exactly the rows in the actor's subtree.
    FOREACH tbl IN ARRAY ARRAY['licences', 'usage_snapshots', 'memberships', 'invitations',
                                'learners', 'assignments', 'enrolments', 'quiz_attempts', 'learner_links',
                                'customer_programmes', 'campaigns', 'campaign_recipients', 'campaign_events'] LOOP
      EXECUTE format(
        'SELECT count(*) FROM %I x JOIN tenant_ancestors a ON a.descendant_id = x.tenant_id WHERE a.ancestor_id = $1',
        tbl) INTO expected USING actor."id";

      SET LOCAL ROLE app_runtime;
      PERFORM set_config('app.actor_tenant', actor."id"::text, true);
      EXECUTE format('SELECT count(*) FROM %I', tbl) INTO visible;
      EXECUTE format(
        'SELECT count(*) FROM %I x WHERE NOT EXISTS (SELECT 1 FROM tenant_ancestors a WHERE a.ancestor_id = $1 AND a.descendant_id = x.tenant_id)',
        tbl) INTO outside USING actor."id";
      RESET ROLE;

      checks := checks + 1;
      IF visible <> expected OR outside <> 0 THEN
        failures := failures || format('%s sees %s %s rows (expected %s, %s outside its subtree)',
          actor."name", visible, tbl, expected, outside);
      END IF;
    END LOOP;

    -- Tenants: own subtree plus the chain above (names only), never sideways.
    SELECT count(*) INTO expected FROM "tenant_ancestors"
      WHERE "ancestor_id" = actor."id" OR ("descendant_id" = actor."id" AND "depth" > 0);
    SET LOCAL ROLE app_runtime;
    PERFORM set_config('app.actor_tenant', actor."id"::text, true);
    SELECT count(*) INTO visible FROM "tenants";
    RESET ROLE;
    checks := checks + 1;
    IF visible <> expected THEN
      failures := failures || format('%s sees %s tenants (expected %s)', actor."name", visible, expected);
    END IF;

    -- Settings: own subtree plus inherited values from above, never sideways.
    SELECT count(*) INTO expected FROM "settings" s
      WHERE EXISTS (SELECT 1 FROM "tenant_ancestors" a
                    WHERE (a."ancestor_id" = actor."id" AND a."descendant_id" = s."tenant_id")
                       OR (a."descendant_id" = actor."id" AND a."ancestor_id" = s."tenant_id"));
    SET LOCAL ROLE app_runtime;
    PERFORM set_config('app.actor_tenant', actor."id"::text, true);
    SELECT count(*) INTO visible FROM "settings";
    RESET ROLE;
    checks := checks + 1;
    IF visible <> expected THEN
      failures := failures || format('%s sees %s settings (expected %s)', actor."name", visible, expected);
    END IF;

    -- Training library: own subtree plus inherited from above, never sideways.
    FOREACH tbl IN ARRAY ARRAY['courses', 'course_modules', 'quiz_questions', 'programmes', 'programme_items', 'phishing_templates'] LOOP
      EXECUTE format(
        'SELECT count(*) FROM %I x WHERE EXISTS (SELECT 1 FROM tenant_ancestors a
           WHERE (a.ancestor_id = $1 AND a.descendant_id = x.owner_tenant_id)
              OR (a.descendant_id = $1 AND a.ancestor_id = x.owner_tenant_id))', tbl)
        INTO expected USING actor."id";
      SET LOCAL ROLE app_runtime;
      PERFORM set_config('app.actor_tenant', actor."id"::text, true);
      EXECUTE format('SELECT count(*) FROM %I', tbl) INTO visible;
      RESET ROLE;
      checks := checks + 1;
      IF visible <> expected THEN
        failures := failures || format('%s sees %s %s rows (expected %s)', actor."name", visible, tbl, expected);
      END IF;
    END LOOP;

    -- Writes into any tenant outside the actor's subtree must be refused.
    FOR other IN
      SELECT t."id", t."name" FROM "tenants" t
      WHERE NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a
                        WHERE a."ancestor_id" = actor."id" AND a."descendant_id" = t."id")
    LOOP
      SET LOCAL ROLE app_runtime;
      PERFORM set_config('app.actor_tenant', actor."id"::text, true);

      -- Each attempt runs in its own sub-transaction and is always undone, so a
      -- leak is reported clearly and cannot affect the checks that follow.
      checks := checks + 8;
      BEGIN
        INSERT INTO "settings" ("tenant_id", "key", "value")
          VALUES (other."id", 'isolation-check', '"x"');
        failures := failures || format('%s could write a setting for %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        INSERT INTO "learners" ("tenant_id", "email", "name")
          VALUES (other."id", 'isolation-check@example.invalid', 'isolation-check');
        failures := failures || format('%s could add a learner to %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR check_violation OR raise_exception THEN NULL;
      END;

      BEGIN
        INSERT INTO "courses" ("owner_tenant_id", "title")
          VALUES (other."id", 'isolation-check');
        failures := failures || format('%s could add a course owned by %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        INSERT INTO "licences" ("tenant_id", "product", "state", "starts_on")
          VALUES (other."id", 'isolation-check', 'paid', current_date);
        failures := failures || format('%s could add a licence to %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        INSERT INTO "tenants" ("parent_id", "level", "name")
          VALUES (other."id", 'customer', 'isolation-check');
        failures := failures || format('%s could create a tenant under %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        UPDATE "licences" SET "state" = 'paid' WHERE "tenant_id" = other."id";
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n > 0 THEN
          failures := failures || format('%s could change %s licence rows of %s', actor."name", n, other."name");
        END IF;
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        UPDATE "tenants" SET "name" = 'isolation-check' WHERE "id" = other."id";
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n > 0 THEN
          failures := failures || format('%s could rename %s', actor."name", other."name");
        END IF;
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      BEGIN
        INSERT INTO "audit_log" ("actor_user_id", "actor_tenant_id", "target_tenant_id", "action")
          VALUES ('isolation-check', actor."id", other."id", 'isolation-check');
        failures := failures || format('%s could write audit entries about %s', actor."name", other."name");
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
      END;

      RESET ROLE;
    END LOOP;

    -- And writes inside the actor's own subtree must still work (the rules are not
    -- simply refusing everything).
    IF actor."level" <> 'customer' THEN
      SET LOCAL ROLE app_runtime;
      PERFORM set_config('app.actor_tenant', actor."id"::text, true);
      checks := checks + 1;
      BEGIN
        INSERT INTO "tenants" ("parent_id", "level", "name")
          VALUES (actor."id", 'customer', 'isolation-check child');
        SELECT count(*) INTO n FROM "tenants" WHERE "name" = 'isolation-check child' AND "parent_id" = actor."id";
        IF n <> 1 THEN
          failures := failures || format('%s created a child tenant but cannot see it', actor."name");
        END IF;
        -- Undo the child straight away so later tenants' counts are unaffected.
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN OTHERS THEN
        IF SQLERRM <> 'undo' THEN
          failures := failures || format('%s could not create a child tenant: %s', actor."name", SQLERRM);
        END IF;
      END;
      RESET ROLE;
    END IF;
  END LOOP;

  -- A customer may only run a programme owned by itself or above it: Brightline's
  -- programmes or courses can never reach a Northgate customer, even via the owner role.
  checks := checks + 1;
  BEGIN
    INSERT INTO "customer_programmes" ("tenant_id", "programme_id", "starts_on", "applied_by")
    SELECT c."id", p."id", current_date, 'isolation-check'
    FROM "tenants" c, "programmes" p
    WHERE c."level" = 'customer'
      AND NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = p."owner_tenant_id" AND a."descendant_id" = c."id")
    LIMIT 1;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN
      failures := failures || 'a customer could be given a programme from outside its branch'::text;
    END IF;
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
  END;

  -- Library items from another branch can never be used, even by referring to their id
  -- directly (foreign keys do not apply row-level security, so the triggers must).
  FOR actor IN
    SELECT m."id" AS msp_id, m."name" AS msp_name,
           (SELECT c."id" FROM "tenants" c WHERE c."parent_id" = m."id" AND c."level" = 'customer' LIMIT 1) AS cust,
           (SELECT x."id" FROM "courses" x WHERE NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = x."owner_tenant_id" AND a."descendant_id" = m."id")
              AND NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = m."id" AND a."descendant_id" = x."owner_tenant_id") LIMIT 1) AS foreign_course,
           (SELECT x."id" FROM "phishing_templates" x WHERE NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = x."owner_tenant_id" AND a."descendant_id" = m."id")
              AND NOT EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = m."id" AND a."descendant_id" = x."owner_tenant_id") LIMIT 1) AS foreign_template,
           (SELECT x."id" FROM "phishing_templates" x WHERE EXISTS (SELECT 1 FROM "tenant_ancestors" a WHERE a."ancestor_id" = x."owner_tenant_id" AND a."descendant_id" = m."id") LIMIT 1) AS own_template
    FROM "tenants" m WHERE m."level" = 'msp'
  LOOP
    SET LOCAL ROLE app_runtime;
    PERFORM set_config('app.actor_tenant', actor.msp_id::text, true);

    IF actor.cust IS NOT NULL AND actor.foreign_course IS NOT NULL THEN
      checks := checks + 1;
      BEGIN
        INSERT INTO "assignments" ("tenant_id", "course_id", "created_by") VALUES (actor.cust, actor.foreign_course, 'isolation-check');
        failures := failures || format('%s could assign a course from another branch', actor.msp_name);
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
      END;
    END IF;

    IF actor.cust IS NOT NULL AND actor.foreign_template IS NOT NULL THEN
      checks := checks + 1;
      BEGIN
        INSERT INTO "campaigns" ("tenant_id", "name", "template_id", "send_on", "created_by")
          VALUES (actor.cust, 'isolation-check', actor.foreign_template, current_date, 'isolation-check');
        failures := failures || format('%s could use a phishing template from another branch', actor.msp_name);
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
      END;
    END IF;

    IF actor.cust IS NOT NULL AND actor.own_template IS NOT NULL AND actor.foreign_course IS NOT NULL THEN
      checks := checks + 1;
      BEGIN
        INSERT INTO "campaigns" ("tenant_id", "name", "template_id", "follow_up_course_id", "send_on", "created_by")
          VALUES (actor.cust, 'isolation-check', actor.own_template, actor.foreign_course, current_date, 'isolation-check');
        failures := failures || format('%s could use a follow-up course from another branch', actor.msp_name);
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
      END;
    END IF;

    IF actor.foreign_course IS NOT NULL THEN
      checks := checks + 1;
      BEGIN
        INSERT INTO "programmes" ("id", "owner_tenant_id", "name")
          VALUES ('00000000-0000-4000-9000-0000000fffff', actor.msp_id, 'isolation-check');
        INSERT INTO "programme_items" ("programme_id", "owner_tenant_id", "course_id", "month_offset")
          VALUES ('00000000-0000-4000-9000-0000000fffff', actor.msp_id, actor.foreign_course, 0);
        failures := failures || format('%s could put a course from another branch in a programme', actor.msp_name);
        RAISE EXCEPTION 'undo';
      EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
      END;
    END IF;

    -- People can only be added to customers, never to an MSP or above.
    checks := checks + 1;
    BEGIN
      INSERT INTO "learners" ("tenant_id", "email", "name") VALUES (actor.msp_id, 'isolation-check@example.invalid', 'x');
      failures := failures || format('%s could add a learner to an MSP rather than a customer', actor.msp_name);
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
    END;

    -- The tenant tree itself can only be extended by the trigger, never edited.
    checks := checks + 1;
    BEGIN
      DELETE FROM "tenant_ancestors" WHERE "descendant_id" = actor.msp_id AND "depth" > 0;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n > 0 THEN
        failures := failures || format('%s could edit the tenant tree', actor.msp_name);
      END IF;
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
    END;
    RESET ROLE;
  END LOOP;

  -- Two customers of the same MSP: their training data must never be linked together.
  FOR actor IN
    SELECT p."id" AS msp_id, p."name" AS msp_name, a."id" AS cust_a, b."id" AS cust_b
    FROM "tenants" p
    JOIN "tenants" a ON a."parent_id" = p."id" AND a."level" = 'customer'
    JOIN "tenants" b ON b."parent_id" = p."id" AND b."level" = 'customer' AND b."id" <> a."id"
    WHERE p."level" = 'msp'
  LOOP
    SET LOCAL ROLE app_runtime;
    PERFORM set_config('app.actor_tenant', actor.msp_id::text, true);
    checks := checks + 2;
    BEGIN
      -- A learner of customer A enrolled on customer B's assignment.
      INSERT INTO "enrolments" ("tenant_id", "assignment_id", "learner_id")
      SELECT actor.cust_b, s."id", l."id"
      FROM "assignments" s, "learners" l
      WHERE s."tenant_id" = actor.cust_b AND l."tenant_id" = actor.cust_a
      LIMIT 1;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n > 0 THEN
        failures := failures || format('%s could enrol one customer''s learner on another customer''s course', actor.msp_name);
      END IF;
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
    END;
    checks := checks + 1;
    BEGIN
      -- A phishing campaign of customer B sent to a learner of customer A.
      INSERT INTO "campaign_recipients" ("tenant_id", "campaign_id", "learner_id", "token_hash")
      SELECT actor.cust_b, c."id", l."id", 'isolation-check'
      FROM "campaigns" c, "learners" l
      WHERE c."tenant_id" = actor.cust_b AND l."tenant_id" = actor.cust_a
      LIMIT 1;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n > 0 THEN
        failures := failures || format('%s could send one customer''s simulation to another customer''s person', actor.msp_name);
      END IF;
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
    END;
    BEGIN
      -- An access link pointing at another customer's learner.
      INSERT INTO "learner_links" ("tenant_id", "learner_id", "token_hash", "expires_at")
      SELECT actor.cust_b, l."id", 'isolation-check', now() + interval '1 day'
      FROM "learners" l WHERE l."tenant_id" = actor.cust_a LIMIT 1;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF n > 0 THEN
        failures := failures || format('%s could link one customer''s learner to another customer', actor.msp_name);
      END IF;
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN check_violation OR raise_exception THEN NULL;
    END;
    RESET ROLE;
  END LOOP;

  -- Without an actor set, the runtime role sees nothing at all.
  PERFORM set_config('app.actor_tenant', '', true);
  SET LOCAL ROLE app_runtime;
  SELECT count(*) INTO visible FROM "tenants";
  SELECT visible + count(*) INTO visible FROM "licences";
  RESET ROLE;
  checks := checks + 1;
  IF visible <> 0 THEN
    failures := failures || format('with no tenant set, %s rows were visible', visible);
  END IF;

  -- Security tables are never readable by the runtime role.
  FOREACH tbl IN ARRAY ARRAY['auth_events', 'two_factors', 'accounts', 'sessions', 'verifications'] LOOP
    checks := checks + 1;
    BEGIN
      SET LOCAL ROLE app_runtime;
      EXECUTE format('SELECT 1 FROM %I LIMIT 1', tbl);
      failures := failures || format('the runtime role can read %s', tbl);
      RAISE EXCEPTION 'undo';
    EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
    END;
    RESET ROLE;
  END LOOP;

  -- Users: only id, name, email and two_factor_enabled are readable, never anything else.
  checks := checks + 1;
  BEGIN
    SET LOCAL ROLE app_runtime;
    PERFORM "email_verified" FROM "users" LIMIT 1;
    failures := failures || 'the runtime role can read users columns beyond the allowed set'::text;
    RAISE EXCEPTION 'undo';
  EXCEPTION WHEN insufficient_privilege OR raise_exception THEN NULL;
  END;
  RESET ROLE;

  IF array_length(failures, 1) > 0 THEN
    RAISE EXCEPTION 'Tenant isolation check failed (% problems): %',
      array_length(failures, 1), array_to_string(failures[1:20], '; ');
  END IF;
  RAISE NOTICE 'Tenant isolation check passed: % checks across % tenants',
    checks, (SELECT count(*) FROM "tenants");
END
$check$;

ROLLBACK;

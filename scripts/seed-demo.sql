-- Demo tenant tree for the foundation build. Safe to run repeatedly: fixed ids,
-- and every insert skips rows that already exist. All names are invented.
--
-- Platform
-- └─ Spambrella (provider)
--    ├─ Example Distribution (distributor)
--    │  ├─ Northgate IT (MSP)
--    │  │  ├─ Harbour Dental            paid
--    │  │  └─ Kestrel Logistics         trial
--    │  └─ Pennine Networks (MSP)
--    │     └─ Moorland Veterinary       paid
--    └─ Brightline MSP (MSP, direct)
--       ├─ Elm Street Accountants     suspended
--       └─ Brightline internal staff  NFR

INSERT INTO "tenants" ("id", "parent_id", "level", "name") VALUES
  ('00000000-0000-4000-8000-000000000001', NULL,                                   'platform',    'Platform'),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'provider',    'Spambrella'),
  ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000002', 'distributor', 'Example Distribution'),
  ('00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000010', 'msp',         'Northgate IT'),
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000010', 'msp',         'Pennine Networks'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000002', 'msp',         'Brightline MSP'),
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000000100', 'customer',    'Harbour Dental'),
  ('00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000000100', 'customer',    'Kestrel Logistics'),
  ('00000000-0000-4000-8000-000000001003', '00000000-0000-4000-8000-000000000101', 'customer',    'Moorland Veterinary'),
  ('00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000000102', 'customer',    'Elm Street Accountants'),
  ('00000000-0000-4000-8000-000000001005', '00000000-0000-4000-8000-000000000102', 'customer',    'Brightline internal staff')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "licences" ("tenant_id", "product", "state", "starts_on", "ends_on") VALUES
  ('00000000-0000-4000-8000-000000001001', 'training', 'paid',      current_date - 120, NULL),
  ('00000000-0000-4000-8000-000000001002', 'training', 'trial',     current_date - 9,   current_date + 21),
  ('00000000-0000-4000-8000-000000001003', 'training', 'paid',      current_date - 60,  NULL),
  ('00000000-0000-4000-8000-000000001004', 'training', 'suspended', current_date - 200, current_date - 10),
  ('00000000-0000-4000-8000-000000001005', 'training', 'nfr',       current_date - 30,  NULL)
ON CONFLICT ("tenant_id", "product") DO NOTHING;

INSERT INTO "usage_snapshots" ("tenant_id", "product", "month", "active_users") VALUES
  ('00000000-0000-4000-8000-000000001001', 'training', date_trunc('month', current_date)::date, 42),
  ('00000000-0000-4000-8000-000000001002', 'training', date_trunc('month', current_date)::date, 18),
  ('00000000-0000-4000-8000-000000001003', 'training', date_trunc('month', current_date)::date, 27),
  ('00000000-0000-4000-8000-000000001004', 'training', date_trunc('month', current_date)::date, 64),
  ('00000000-0000-4000-8000-000000001005', 'training', date_trunc('month', current_date)::date, 9)
ON CONFLICT ("tenant_id", "product", "month") DO NOTHING;

-- Branding: the provider sets the accent; Brightline overrides it.
INSERT INTO "settings" ("tenant_id", "key", "value", "state") VALUES
  ('00000000-0000-4000-8000-000000000002', 'theme.accent', '"#0f766e"', 'override'),
  ('00000000-0000-4000-8000-000000000102', 'theme.accent', '"#6d28d9"', 'override')
ON CONFLICT ("tenant_id", "key") DO NOTHING;

-- ------------------------------------------------------------------
-- Demo training content (placeholder; real courses are loaded later).
-- Owned by Spambrella, so every customer beneath inherits them.
-- ------------------------------------------------------------------
INSERT INTO "courses" ("id", "owner_tenant_id", "title", "summary", "minutes", "pass_mark") VALUES
  ('00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002',
   'Spotting phishing emails', 'How to recognise a fake email, check a link before you click, and what to do if you already have.', 10, 80),
  ('00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002',
   'Passwords and two-step sign-in', 'Why reused passwords are the problem, how a password manager helps, and why the second step matters.', 8, 80),
  ('00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002',
   'Working safely away from the office', 'Public Wi-Fi, screens in public places, lost devices and what to report.', 8, 80)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "course_modules" ("id", "course_id", "owner_tenant_id", "position", "title", "body") VALUES
  ('00000000-0000-4000-9000-0000000d0011', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 1,
   'What a phishing email is',
   E'A phishing email pretends to come from someone you trust so that you will click a link, open an attachment, pay an invoice or share a password.\n\nMost are not clever. They work because they arrive when you are busy and they make you feel you must act now.\n\nThe common signs: urgency ("your account closes today"), a request that skips the usual process, a sender address that is nearly right, and a greeting that does not use your name.'),
  ('00000000-0000-4000-9000-0000000d0012', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 2,
   'Checking links and senders',
   E'Before you click, hover over the link (or press and hold on a phone) and read where it really goes. The name of the site is the part just before the first single slash.\n\nLook at the full sender address, not just the display name. "Accounts Team" can be anyone.\n\nIf an email asks you to change bank details, pay someone new or sign in somewhere, check it another way: call the person on a number you already have, not one in the email.'),
  ('00000000-0000-4000-9000-0000000d0013', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 3,
   'If you think you have clicked',
   E'Tell your IT contact straight away. Minutes matter, and nobody will be cross that you reported it.\n\nIf you typed a password into the page, change it now, starting with any other account that uses the same password.\n\nDo not delete the email: IT may need it to protect everyone else.'),
  ('00000000-0000-4000-9000-0000000d0021', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 1,
   'Why reused passwords are the problem',
   E'When one website is breached, criminals try the same email and password on hundreds of others. If you reuse a password, one breach opens many doors.\n\nA long password made of a few random words is stronger and easier to remember than a short one full of symbols.'),
  ('00000000-0000-4000-9000-0000000d0022', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 2,
   'Let a password manager remember',
   E'A password manager creates and stores a different password for every site. You remember one strong password; it remembers the rest.\n\nIt also refuses to fill in your password on a fake site, which is a useful extra check against phishing.'),
  ('00000000-0000-4000-9000-0000000d0023', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 3,
   'The second step',
   E'Two-step sign-in asks for something you have (usually your phone) as well as your password. A stolen password alone is then not enough.\n\nNever approve a sign-in request you did not start, and never read out a sign-in code to someone who calls you, whoever they say they are.'),
  ('00000000-0000-4000-9000-0000000d0031', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 1,
   'Public Wi-Fi and hotspots',
   E'Free Wi-Fi in cafés, hotels and stations is shared with strangers. Use your phone''s hotspot or your organisation''s VPN for work.\n\nBe wary of networks with names that look official but that nobody told you about.'),
  ('00000000-0000-4000-9000-0000000d0032', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 2,
   'Screens and conversations',
   E'People can read your screen over your shoulder on a train and hear your calls in a café. Sit with your back to a wall where you can, and keep client names out of public conversations.\n\nLock your screen every time you step away, even for a minute.'),
  ('00000000-0000-4000-9000-0000000d0033', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 3,
   'Lost or stolen devices',
   E'Report a lost laptop or phone as soon as you notice, even if you think it will turn up. IT can lock or wipe it remotely, but only if they know.\n\nKeep devices with you in transit; never leave them visible in a car.')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "quiz_questions" ("id", "course_id", "owner_tenant_id", "position", "prompt", "options", "correct_index", "explanation") VALUES
  ('00000000-0000-4000-9000-0000000e0011', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 1,
   'An email says your mailbox will be closed today unless you sign in. What is the biggest warning sign?',
   '["The urgency", "It mentions your mailbox", "It arrived in the morning"]', 0, 'Pressure to act right now is the most common sign of phishing.'),
  ('00000000-0000-4000-9000-0000000e0012', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 2,
   'How do you see where a link really goes before you click?',
   '["Trust the words in the link", "Hover over it, or press and hold on a phone", "Reply and ask the sender"]', 1, 'Hovering shows the real address; the visible words can say anything.'),
  ('00000000-0000-4000-9000-0000000e0013', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 3,
   'A supplier emails new bank details for their next invoice. What should you do?',
   '["Update the details and pay", "Reply to the email to confirm", "Call the supplier on a number you already have"]', 2, 'Check changes to payment details through a separate channel you already trust.'),
  ('00000000-0000-4000-9000-0000000e0014', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 4,
   'You typed your password into a page and then realised it was fake. What first?',
   '["Delete the email and say nothing", "Tell IT and change the password straight away", "Wait to see if anything happens"]', 1, 'Report it and change the password immediately; speed limits the damage.'),
  ('00000000-0000-4000-9000-0000000e0015', '00000000-0000-4000-9000-00000000c001', '00000000-0000-4000-8000-000000000002', 5,
   'The display name says "Accounts Team". What should you check?',
   '["The full email address behind it", "The font of the email", "Nothing, the name is enough"]', 0, 'Display names can be set to anything; the address is what counts.'),
  ('00000000-0000-4000-9000-0000000e0021', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 1,
   'Why is reusing a password risky?',
   '["It is hard to remember", "One breach can open all your accounts", "Websites do not allow it"]', 1, 'Criminals try leaked passwords on many other sites.'),
  ('00000000-0000-4000-9000-0000000e0022', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 2,
   'Which is the strongest password?',
   '["Summer2026!", "P@ssw0rd", "kettle river pocket lantern"]', 2, 'Length beats complexity; several random words are hard to guess.'),
  ('00000000-0000-4000-9000-0000000e0023', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 3,
   'You get a sign-in approval request on your phone that you did not start. What do you do?',
   '["Approve it to make it stop", "Deny it and tell IT", "Ignore it"]', 1, 'Deny it: someone may have your password. Tell IT so it can be changed.'),
  ('00000000-0000-4000-9000-0000000e0024', '00000000-0000-4000-9000-00000000c002', '00000000-0000-4000-8000-000000000002', 4,
   'Someone from "IT" phones and asks for the code just sent to your phone. You…',
   '["Read it out, they are from IT", "Refuse and report the call", "Send it by text instead"]', 1, 'Nobody genuine needs your sign-in code.'),
  ('00000000-0000-4000-9000-0000000e0031', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 1,
   'What is the safer way to get online for work in a café?',
   '["The café''s free Wi-Fi", "Your phone''s hotspot or the VPN", "Any network with a strong signal"]', 1, 'Use a connection you control or the organisation''s VPN.'),
  ('00000000-0000-4000-9000-0000000e0032', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 2,
   'You step away from your laptop for one minute. You should…',
   '["Lock the screen", "Close the lid halfway", "Ask a stranger to watch it"]', 0, 'Lock it every time, however short the break.'),
  ('00000000-0000-4000-9000-0000000e0033', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 3,
   'You cannot find your work phone after a trip. When should you report it?',
   '["After a week of looking", "Straight away", "Only if it had client data on it"]', 1, 'Report straight away so IT can lock or wipe it.'),
  ('00000000-0000-4000-9000-0000000e0034', '00000000-0000-4000-9000-00000000c003', '00000000-0000-4000-8000-000000000002', 4,
   'A Wi-Fi network called "Station-Free-WiFi-Official" appears. Nobody told you about it. It is…',
   '["Safe because it says official", "Possibly fake; avoid it for work", "Faster than the others"]', 1, 'Anyone can name a network anything.')
ON CONFLICT ("id") DO NOTHING;

-- Demo learners and progress at Harbour Dental, so reports have something to show.
INSERT INTO "learners" ("id", "tenant_id", "email", "name", "department") VALUES
  ('00000000-0000-4000-9000-0000000f1001', '00000000-0000-4000-8000-000000001001', 'amira.khan@harbour-dental.example', 'Amira Khan', 'Reception'),
  ('00000000-0000-4000-9000-0000000f1002', '00000000-0000-4000-8000-000000001001', 'ben.okafor@harbour-dental.example', 'Ben Okafor', 'Clinical'),
  ('00000000-0000-4000-9000-0000000f1003', '00000000-0000-4000-8000-000000001001', 'chloe.evans@harbour-dental.example', 'Chloe Evans', 'Clinical'),
  ('00000000-0000-4000-9000-0000000f1004', '00000000-0000-4000-8000-000000001001', 'dev.patel@harbour-dental.example', 'Dev Patel', 'Practice management'),
  ('00000000-0000-4000-9000-0000000f1005', '00000000-0000-4000-8000-000000001001', 'ella.murphy@harbour-dental.example', 'Ella Murphy', 'Reception'),
  ('00000000-0000-4000-9000-0000000f1006', '00000000-0000-4000-8000-000000001001', 'finn.walsh@harbour-dental.example', 'Finn Walsh', 'Clinical')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "assignments" ("id", "tenant_id", "course_id", "due_on", "created_by") VALUES
  ('00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-00000000c001', current_date + 14, 'seed')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "enrolments" ("id", "tenant_id", "assignment_id", "learner_id", "status", "modules_done", "best_score", "completed_at", "certificate_code") VALUES
  ('00000000-0000-4000-9000-0000000b1001', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1001', 'completed', 3, 100, now() - interval '2 days', 'DEMO-HD-0001'),
  ('00000000-0000-4000-9000-0000000b1002', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1002', 'completed', 3, 80, now() - interval '1 day', 'DEMO-HD-0002'),
  ('00000000-0000-4000-9000-0000000b1003', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1003', 'in_progress', 2, NULL, NULL, NULL),
  ('00000000-0000-4000-9000-0000000b1004', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1004', 'not_started', 0, NULL, NULL, NULL),
  ('00000000-0000-4000-9000-0000000b1005', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1005', 'not_started', 0, NULL, NULL, NULL),
  ('00000000-0000-4000-9000-0000000b1006', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000a1001', '00000000-0000-4000-9000-0000000f1006', 'not_started', 0, NULL, NULL, NULL)
ON CONFLICT ("id") DO NOTHING;

-- A course of Brightline's own (only Brightline and its customers may see it), and a
-- second customer with learners and an assignment under Northgate IT. These give the
-- isolation check something to test sideways access against.
INSERT INTO "courses" ("id", "owner_tenant_id", "title", "summary", "minutes") VALUES
  ('00000000-0000-4000-9000-00000000c101', '00000000-0000-4000-8000-000000000102',
   'Brightline: reporting a suspicious email', 'How Brightline customers report a suspicious email to the helpdesk.', 5)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "course_modules" ("id", "course_id", "owner_tenant_id", "position", "title", "body") VALUES
  ('00000000-0000-4000-9000-0000000d1011', '00000000-0000-4000-9000-00000000c101', '00000000-0000-4000-8000-000000000102', 1,
   'Use the report button', E'Use the report button in Outlook, or forward the email to the helpdesk as an attachment.\n\nThen delete it from your inbox.')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "quiz_questions" ("id", "course_id", "owner_tenant_id", "position", "prompt", "options", "correct_index", "explanation") VALUES
  ('00000000-0000-4000-9000-0000000e1011', '00000000-0000-4000-9000-00000000c101', '00000000-0000-4000-8000-000000000102', 1,
   'What do you do with a suspicious email?', '["Reply to it", "Report it with the report button", "Forward it to colleagues"]', 1, 'Report it so the helpdesk can protect everyone.')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "learners" ("id", "tenant_id", "email", "name", "department") VALUES
  ('00000000-0000-4000-9000-0000000f2001', '00000000-0000-4000-8000-000000001002', 'gina.ross@kestrel-logistics.example', 'Gina Ross', 'Operations'),
  ('00000000-0000-4000-9000-0000000f2002', '00000000-0000-4000-8000-000000001002', 'hari.singh@kestrel-logistics.example', 'Hari Singh', 'Finance'),
  ('00000000-0000-4000-9000-0000000f2003', '00000000-0000-4000-8000-000000001002', 'ivy.brown@kestrel-logistics.example', 'Ivy Brown', 'Operations')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "assignments" ("id", "tenant_id", "course_id", "due_on", "created_by") VALUES
  ('00000000-0000-4000-9000-0000000a2001', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000c002', current_date + 21, 'seed')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "enrolments" ("id", "tenant_id", "assignment_id", "learner_id") VALUES
  ('00000000-0000-4000-9000-0000000b2001', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-0000000a2001', '00000000-0000-4000-9000-0000000f2001'),
  ('00000000-0000-4000-9000-0000000b2002', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-0000000a2001', '00000000-0000-4000-9000-0000000f2002'),
  ('00000000-0000-4000-9000-0000000b2003', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-0000000a2001', '00000000-0000-4000-9000-0000000f2003')
ON CONFLICT ("id") DO NOTHING;

-- Standard programme from Spambrella: the three placeholder courses spread over a year.
INSERT INTO "programmes" ("id", "owner_tenant_id", "name", "description") VALUES
  ('00000000-0000-4000-9000-000000009001', '00000000-0000-4000-8000-000000000002',
   'Standard 12-month programme', 'Phishing first, then passwords, then working away from the office.')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "programme_items" ("id", "programme_id", "owner_tenant_id", "course_id", "month_offset") VALUES
  ('00000000-0000-4000-9000-000000009101', '00000000-0000-4000-9000-000000009001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-9000-00000000c001', 0),
  ('00000000-0000-4000-9000-000000009102', '00000000-0000-4000-9000-000000009001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-9000-00000000c002', 4),
  ('00000000-0000-4000-9000-000000009103', '00000000-0000-4000-9000-000000009001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-9000-00000000c003', 8)
ON CONFLICT ("id") DO NOTHING;

-- A Brightline programme, so the isolation check can prove it never reaches others.
INSERT INTO "programmes" ("id", "owner_tenant_id", "name", "description") VALUES
  ('00000000-0000-4000-9000-000000009002', '00000000-0000-4000-8000-000000000102', 'Brightline onboarding', 'Brightline''s own reporting course.')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "programme_items" ("id", "programme_id", "owner_tenant_id", "course_id", "month_offset") VALUES
  ('00000000-0000-4000-9000-000000009201', '00000000-0000-4000-9000-000000009002', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-9000-00000000c101', 0)
ON CONFLICT ("id") DO NOTHING;

-- Placeholder phishing templates. Invented organisations and domains only: no real
-- brands. Placeholders: {{first_name}}, {{link}}.
INSERT INTO "phishing_templates" ("id", "owner_tenant_id", "name", "difficulty", "sender_name", "sender_local", "subject", "body", "landing", "lesson") VALUES
  ('00000000-0000-4000-9000-00000000f001', '00000000-0000-4000-8000-000000000002', 'Shared document', 1,
   'Document Sharing', 'documents', 'A document has been shared with you',
   E'Hi {{first_name}},\n\nA colleague has shared "Q4 budget review.xlsx" with you.\n\nOpen document: {{link}}\n\nThis link expires in 24 hours.',
   'login',
   'This was a practice phishing email from your IT team. Warning signs: an unexpected document from no-one in particular, a vague sender, and a deadline. Real shared files come from someone you can name; if in doubt, ask them.'),
  ('00000000-0000-4000-9000-00000000f002', '00000000-0000-4000-8000-000000000002', 'Parcel could not be delivered', 1,
   'Delivery Notifications', 'tracking', 'We missed you: delivery attempt failed',
   E'Hello {{first_name}},\n\nWe tried to deliver your parcel today but nobody was available.\n\nReschedule delivery: {{link}}\n\nA redelivery fee may apply.',
   'teach',
   'This was a practice phishing email from your IT team. Fake delivery messages work because most of us are expecting something. Check deliveries on the retailer''s own website or app, not through a link in an email.'),
  ('00000000-0000-4000-9000-00000000f003', '00000000-0000-4000-8000-000000000002', 'Password expiring', 2,
   'IT Service Desk', 'it-support', 'Action required: your password expires today',
   E'Dear {{first_name}},\n\nYour network password expires in 4 hours. To keep access to email and files, confirm your current password now.\n\nKeep my password: {{link}}\n\nIT Service Desk',
   'login',
   'This was a practice phishing email from your IT team. Genuine IT teams never ask you to confirm your current password through a link. The urgency ("4 hours") is the giveaway.')
ON CONFLICT ("id") DO NOTHING;

-- A finished demo campaign at Kestrel Logistics, so results and the isolation check
-- have data. Recipient tokens are placeholders that cannot be opened.
INSERT INTO "campaigns" ("id", "tenant_id", "name", "template_id", "follow_up_course_id", "status", "send_on", "created_by", "completed_at") VALUES
  ('00000000-0000-4000-9000-00000000ca01', '00000000-0000-4000-8000-000000001002', 'November baseline', '00000000-0000-4000-9000-00000000f002',
   '00000000-0000-4000-9000-00000000c001', 'completed', current_date - 20, 'seed', now() - interval '13 days')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "campaign_recipients" ("id", "tenant_id", "campaign_id", "learner_id", "token_hash", "sent_at", "visited_at", "clicked_at", "scanner_visits") VALUES
  ('00000000-0000-4000-9000-00000000cb01', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000ca01', '00000000-0000-4000-9000-0000000f2001', 'seed-not-a-token-1', now() - interval '20 days', now() - interval '20 days', now() - interval '20 days', 1),
  ('00000000-0000-4000-9000-00000000cb02', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000ca01', '00000000-0000-4000-9000-0000000f2002', 'seed-not-a-token-2', now() - interval '20 days', now() - interval '20 days', NULL, 1),
  ('00000000-0000-4000-9000-00000000cb03', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000ca01', '00000000-0000-4000-9000-0000000f2003', 'seed-not-a-token-3', now() - interval '20 days', NULL, NULL, 0)
ON CONFLICT ("id") DO NOTHING;

-- Rows that give the isolation check something to catch in every table (a check over
-- empty tables proves nothing). None of these can be used to sign in or to open
-- anything: the demo admins have no password, and the token hashes match no token.
INSERT INTO "users" ("id", "name", "email", "email_verified") VALUES
  ('demo-admin-northgate', 'Demo admin (cannot sign in)', 'demo-admin@northgate-it.example', false),
  ('demo-admin-brightline', 'Demo admin (cannot sign in)', 'demo-admin@brightline-msp.example', false)
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "memberships" ("tenant_id", "user_id", "role") VALUES
  ('00000000-0000-4000-8000-000000000100', 'demo-admin-northgate', 'admin'),
  ('00000000-0000-4000-8000-000000000102', 'demo-admin-brightline', 'admin')
ON CONFLICT ("tenant_id", "user_id") DO NOTHING;

INSERT INTO "invitations" ("id", "tenant_id", "email", "role", "token_hash", "invited_by", "expires_at", "revoked_at") VALUES
  ('00000000-0000-4000-9000-0000000ee001', '00000000-0000-4000-8000-000000000100', 'withdrawn@northgate-it.example', 'technician',
   'seed-not-a-token-invitation', 'demo-admin-northgate', now() + interval '7 days', now())
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "quiz_attempts" ("id", "tenant_id", "enrolment_id", "answers", "score", "passed") VALUES
  ('00000000-0000-4000-9000-0000000dd001', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000b1001', '{}', 100, true),
  ('00000000-0000-4000-9000-0000000dd002', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000b1002', '{}', 80, true)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "campaign_events" ("id", "tenant_id", "recipient_id", "type", "is_scanner") VALUES
  ('00000000-0000-4000-9000-0000000cc001', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000cb01', 'click', false),
  ('00000000-0000-4000-9000-0000000cc002', '00000000-0000-4000-8000-000000001002', '00000000-0000-4000-9000-00000000cb02', 'visit', true)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "phishing_templates" ("id", "owner_tenant_id", "name", "difficulty", "sender_name", "sender_local", "subject", "body", "landing", "lesson") VALUES
  ('00000000-0000-4000-9000-00000000f101', '00000000-0000-4000-8000-000000000102', 'Brightline: helpdesk ticket', 1,
   'Helpdesk', 'helpdesk', 'Your ticket has been updated', E'Hi {{first_name}},\n\nView your ticket: {{link}}', 'teach',
   'This was a practice phishing email from Brightline. Check ticket updates in the helpdesk portal itself.')
ON CONFLICT ("id") DO NOTHING;

-- An expired learner link (unusable: the hash matches no token) and a running programme,
-- for the same reason as above.
INSERT INTO "learner_links" ("id", "tenant_id", "learner_id", "token_hash", "expires_at") VALUES
  ('00000000-0000-4000-9000-0000000ab001', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-0000000f1001',
   'seed-not-a-token-link', now() - interval '1 day')
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "customer_programmes" ("id", "tenant_id", "programme_id", "starts_on", "applied_by") VALUES
  ('00000000-0000-4000-9000-0000000ac001', '00000000-0000-4000-8000-000000001001', '00000000-0000-4000-9000-000000009001', current_date - 30, 'seed')
ON CONFLICT ("id") DO NOTHING;

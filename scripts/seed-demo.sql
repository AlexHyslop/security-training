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

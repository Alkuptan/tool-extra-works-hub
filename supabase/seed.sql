-- LOCAL DEV SEED — runs only on `pnpm db:reset` against the LOCAL database.
-- (For a linked cloud dev project, use `pnpm seed-dev` instead — it goes
-- through the admin API.)
--
-- Dev logins (local only — never create these on a production project):
--   admin@dev.local   / devpassword123   (admin)
--   member@dev.local  / devpassword123   (member)
-- The negative-permission check in the verification loop signs in as
-- member@dev.local and confirms members CANNOT do admin things.

-- Creating auth users directly in SQL is a local-dev-only pattern; the
-- handle_new_user trigger creates the matching profiles rows.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change, email_change_token_new
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000001',
    'authenticated', 'authenticated', 'admin@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Admin","role":"admin"}',
    now(), now(), '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '00000000-0000-0000-0000-000000000002',
    'authenticated', 'authenticated', 'member@dev.local',
    extensions.crypt('devpassword123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Dev Member","role":"member"}',
    now(), now(), '', '', '', ''
  );

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
values
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    '{"sub":"00000000-0000-0000-0000-000000000001","email":"admin@dev.local","email_verified":true}',
    'email', now(), now(), now()
  ),
  (
    gen_random_uuid(), '00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000002',
    '{"sub":"00000000-0000-0000-0000-000000000002","email":"member@dev.local","email_verified":true}',
    'email', now(), now(), now()
  );

-- Promote the dev admin. handle_new_user() deliberately creates every profile
-- as 'member' (it never trusts client-supplied roles); admins are always set
-- explicitly by a trusted path — here the seed, in prod the create-admin
-- script / invite action.
update public.profiles set role = 'admin' where email = 'admin@dev.local';

-- Sample rows for the teaching slice (deleted along with it by /kickoff).
-- A third dev user: the project manager (one seeded login per role).
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change, email_change_token_new
)
values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-0000-4000-8000-000000000003',
  'authenticated', 'authenticated', 'pm@dev.local',
  extensions.crypt('devpassword123', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Dev PM","role":"project_manager"}',
  now(), now(), '', '', '', ''
);
insert into auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
values (
  gen_random_uuid(), '11111111-0000-4000-8000-000000000003',
  '11111111-0000-4000-8000-000000000003',
  '{"sub":"11111111-0000-4000-8000-000000000003","email":"pm@dev.local","email_verified":true}',
  'email', now(), now(), now()
);
update public.profiles set role = 'project_manager' where email = 'pm@dev.local';

-- Sample register rows for local development. Invented data: no real client,
-- unit or amount. The real data is loaded with scripts/load-initial-data.ts.
insert into public.project_managers (id, name, team, profile_id) values
  ('22222222-0000-4000-8000-000000000001', 'Dev PM', 'Team A', '11111111-0000-4000-8000-000000000003'),
  ('22222222-0000-4000-8000-000000000002', 'Second PM', 'Team B', null);
insert into public.project_managers (name, is_active, is_legacy) values ('Legacy (no record)', false, true);

insert into public.units (unit_code, project, delivery_date, readiness_date, status) values
  ('DEMO-01', 'Demo Bay', '2027-06-30', null, 'Not delivered'),
  ('DEMO-02', 'Demo Bay', '2025-03-31', '2025-03-15', 'Handed-over');

insert into public.cases (id, finance_system, invoice_id, quotation_id, invoice_date, client_name, unit_code, sector,
  service, amount_before_vat_egp, total_incl_vat_egp, agreement_subtotal_egp, stream, category, fee_type, status,
  scope_of_work, zone, invoice_paid_on, contractual_duration_days) values
  ('33333333-0000-4000-8000-000000000001', 'GS', 900001, 800001, '2026-09-01', 'Sample Client One', 'DEMO-02', 'Demo Bay',
   'Swimming Pool', 1000000, 1140000, 700000, 'after_delivery', 'works', null, 'in_progress', 'Swimming Pool', 'Demo Bay', '2026-09-05', 120),
  ('33333333-0000-4000-8000-000000000002', 'GS', 900002, 800002, '2026-10-10', 'Sample Client Two', 'DEMO-02', 'Demo Bay',
   'Pergola', 250000, 285000, null, 'after_delivery', 'works', null, 'unassigned', 'Pergola', 'Demo Bay', '2026-10-12', 45),
  -- the same invoice number in the other finance system: must not collide
  ('33333333-0000-4000-8000-000000000003', 'RE', 900001, 700001, '2026-08-20', 'Sample Client Three', 'DEMO-01', 'Demo Bay',
   'Outdoor Room', 800000, 912000, null, 'before_delivery', 'works', null, 'not_started', 'Outdoor Room', 'Demo Bay', '2026-08-25', null),
  ('33333333-0000-4000-8000-000000000004', 'GS', 900003, 800003, '2026-10-15', 'Sample Client One', 'DEMO-02', 'Demo Bay',
   'Administrative fees', 5000, 5700, null, null, 'fees', 'admin', 'fees', null, 'Demo Bay', '2026-10-15', null);
insert into public.case_financials (case_id, dry_cost_egp, dry_cost_source) values
  ('33333333-0000-4000-8000-000000000001', 650000, 'igouna');
insert into public.agreements (finance_system, agreement_id, invoice_id, case_id, quotation_id, subcontract_serial,
  subcontractor, engineer, period_days, agreement_date, currency, rate, total) values
  ('GS', 950001, 900001, '33333333-0000-4000-8000-000000000001', 800001, '5001', 'Sample Contractor', 'Sample Engineer', 120, '2026-09-10', 'LE', 1, 735000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('33333333-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', 'current', '2026-09-06'),
  ('33333333-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000002', 'current', '2026-08-26');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('33333333-0000-4000-8000-000000000001', '2026-10-17', 0.20, 'migration', '2026-10-23'),
  ('33333333-0000-4000-8000-000000000001', '2026-10-31', 0.35, 'migration', '2026-11-06');

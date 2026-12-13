-- Who may save the client's email from a case (0069, plan 062 step 2): the
-- admin and whoever holds the case; on the unit when the unit is known, else
-- on the case; never emptied; legacy cases are the admin's. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/client_email.test.sql
begin;

create or replace function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
end $$;
create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;
create or replace function pg_temp.c(p_case text) returns uuid language sql as $$
  select ('8f333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
-- true when the call is refused; the message must hold p_like
create or replace function pg_temp.refused(p_case text, p_emails text, p_like text) returns boolean language plpgsql as $$
begin
  perform public.set_case_client_email(pg_temp.c(p_case), p_emails, null);
  return false;
exception when others then
  return sqlerrm ilike '%' || p_like || '%';
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('8f111111-0000-4000-8000-000000000001', 'ce-admin@test.local', '{"full_name":"CE Admin"}'),
  ('8f111111-0000-4000-8000-000000000002', 'ce-pm@test.local', '{"full_name":"CE PM"}'),
  ('8f111111-0000-4000-8000-000000000003', 'ce-other@test.local', '{"full_name":"CE Other"}'),
  ('8f111111-0000-4000-8000-000000000004', 'ce-viewer@test.local', '{"full_name":"CE Viewer"}');
update public.profiles set role = 'admin' where id = '8f111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in
  ('8f111111-0000-4000-8000-000000000002', '8f111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('8f222222-0000-4000-8000-00000000000a', 'CE PM', '8f111111-0000-4000-8000-000000000002'),
  ('8f222222-0000-4000-8000-00000000000b', 'CE Other', '8f111111-0000-4000-8000-000000000003');
insert into public.units (id, unit_code) values ('8f444444-0000-4000-8000-000000000001', 'CE-UNIT-1');

insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, is_legacy,
                          amount_before_vat_egp, total_incl_vat_egp) values
  (pg_temp.c('a1'), 'GS', 990950001, 'CE-UNIT-1', 'after_delivery', 'works', 'in_progress', false, 1000, 1140),
  -- the same unit: another PM's case, one on hold, and an old legacy one
  (pg_temp.c('a2'), 'GS', 990950002, 'CE-UNIT-1', 'after_delivery', 'works', 'in_progress', false, 1000, 1140),
  (pg_temp.c('a3'), 'GS', 990950003, 'CE-UNIT-1', 'after_delivery', 'works', 'completed', true, 1000, 1140),
  -- a unit that is not in Units
  (pg_temp.c('b1'), 'GS', 990950004, 'CE-NOT-LISTED', 'after_delivery', 'works', 'in_progress', false, 1000, 1140),
  -- the PM's own legacy case
  (pg_temp.c('b2'), 'GS', 990950005, 'CE-NOT-LISTED-2', 'after_delivery', 'works', 'completed', true, 1000, 1140);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('a1'), '8f222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  (pg_temp.c('a2'), '8f222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('b1'), '8f222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  (pg_temp.c('b2'), '8f222222-0000-4000-8000-00000000000a', 'current', '2026-03-01');

set local role authenticated;

-- a viewer, and a PM on someone else's case
select pg_temp.act_as('8f111111-0000-4000-8000-000000000004');
select pg_temp.ok(pg_temp.refused('a1', 'x@test.local', 'only on your own cases'), 'a viewer cannot set it');
select pg_temp.act_as('8f111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.refused('a2', 'x@test.local', 'only on your own cases'), 'a PM cannot set it on another PM''s case');
select pg_temp.ok(pg_temp.refused('a1', '  ', 'Enter the client'), 'it cannot be emptied');
select pg_temp.ok(pg_temp.refused('a1', 'good@test.local; not-an-address', 'not an email address'), 'text that is not an address is refused');
select pg_temp.ok(pg_temp.refused('b2', 'x@test.local', 'legacy'), 'the PM''s own legacy case is the admin''s to change');

-- the PM's own case, unit in Units: saved on the unit, every open case of the unit takes it
select pg_temp.ok(public.set_case_client_email(pg_temp.c('a1'), ' one@test.local , two@test.local ', null) = 2,
  'the PM saves it on their own case: two cases of the unit take it');
reset role;
select pg_temp.ok((select client_emails = 'one@test.local; two@test.local' from units where unit_code = 'CE-UNIT-1'),
  'it is kept on the unit, tidied');
select pg_temp.ok((select bool_and(client_email = 'one@test.local; two@test.local') from cases where id in (pg_temp.c('a1'), pg_temp.c('a2'))),
  'the unit''s open cases carry it, the other PM''s too');
select pg_temp.ok((select client_email is null from cases where id = pg_temp.c('a3')),
  'the unit''s legacy case is not touched by a PM''s save');
select pg_temp.ok((select count(*) = 1 and bool_and(changed_by = '8f111111-0000-4000-8000-000000000002')
                   from change_log where table_name = 'units' and record_id = '8f444444-0000-4000-8000-000000000001' and field = 'client_emails'),
  'the change is in the history under the PM''s name');

-- unit not in Units: on the case
set local role authenticated;
select pg_temp.act_as('8f111111-0000-4000-8000-000000000002');
select pg_temp.ok(public.set_case_client_email(pg_temp.c('b1'), 'solo@test.local', 'From the client') = 1, 'unit not listed: saved on the case');
select pg_temp.ok(public.set_case_client_email(pg_temp.c('b1'), 'solo@test.local', null) = 0, 'the same address again changes nothing');
reset role;
select pg_temp.ok((select client_email = 'solo@test.local' from cases where id = pg_temp.c('b1')), 'the case carries it');
select pg_temp.ok((select count(*) = 1 from change_log where record_id = pg_temp.c('b1') and field = 'client_email' and note = 'From the client'),
  'one line in the history, with the note given');

-- the admin: anywhere, the legacy case included
set local role authenticated;
select pg_temp.act_as('8f111111-0000-4000-8000-000000000001');
select pg_temp.ok(public.set_case_client_email(pg_temp.c('a2'), 'three@test.local', null) = 3, 'the admin saves it from any case: all three cases of the unit');
reset role;
select pg_temp.ok((select client_email = 'three@test.local' from cases where id = pg_temp.c('a3')), 'the legacy case takes the admin''s');

rollback;

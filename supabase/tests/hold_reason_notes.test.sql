-- A new hold reason is also written on top of the case's notes (0071, plan
-- 062 step 4), whichever way it is saved. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/hold_reason_notes.test.sql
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
create or replace function pg_temp.notes() returns text language sql as $$
  select notes from public.cases where id = '7e333333-0000-4000-8000-0000000000a1'
$$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7e111111-0000-4000-8000-000000000002', 'hr-pm@test.local', '{"full_name":"HR PM"}');
update public.profiles set role = 'project_manager' where id = '7e111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('7e222222-0000-4000-8000-00000000000a', 'HR PM', '7e111111-0000-4000-8000-000000000002');
insert into public.cases (id, finance_system, invoice_id, stream, category, status, notes,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_paid_on, contractual_duration_days, duration_days) values
  ('7e333333-0000-4000-8000-0000000000a1', 'GS', 990970001, 'after_delivery', 'works', 'in_progress', 'An older note', 1000, 1140, '2026-03-01', 120, 100);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('7e333333-0000-4000-8000-0000000000a1', '7e222222-0000-4000-8000-00000000000a', 'current', '2026-03-01');

set local role authenticated;
select pg_temp.act_as('7e111111-0000-4000-8000-000000000002');

-- the PM holds the case
select public.pm_set_hold('7e333333-0000-4000-8000-0000000000a1', true, 'Client  travelling until January');
select pg_temp.ok(pg_temp.notes() ~ '^\[\d\d \w{3} \d{4} · HR PM\] Hold reason: Client travelling until January\nAn older note$',
  'going on hold: the reason is a dated, signed line on top of the notes; the older note stays under it');
select pg_temp.ok((select hold_reason = 'Client  travelling until January' and status = 'hold' from public.cases where id = '7e333333-0000-4000-8000-0000000000a1'),
  'the reason is in its own box too, and the case is on hold');

-- the reason is changed in the case's form, with the notes as the form holds them
select public.pm_update_case('7e333333-0000-4000-8000-0000000000a1', 'hold', pg_temp.notes(), 'Waiting for the client''s tiles', null);
select pg_temp.ok(pg_temp.notes() ~ '^\[[^\]]+\] Hold reason: Waiting for the client''s tiles\n\[[^\]]+\] Hold reason: Client travelling until January\nAn older note$',
  'a changed reason adds a new line on top; the earlier reason stays in the notes');

-- saving the form again with the same reason adds nothing
select public.pm_update_case('7e333333-0000-4000-8000-0000000000a1', 'hold', pg_temp.notes(), ' Waiting for the   client''s tiles ', 'Call the client');
select pg_temp.ok((select count(*) = 2 from regexp_matches(pg_temp.notes(), 'Hold reason:', 'g')),
  'the same reason saved again is not written twice');

-- resumed: the lines stay
select public.pm_set_hold('7e333333-0000-4000-8000-0000000000a1', false, 'Client is back');
select pg_temp.ok((select count(*) = 2 from regexp_matches(pg_temp.notes(), 'Hold reason:', 'g'))
                  and (select status = 'in_progress' or status = 'not_started' from public.cases where id = '7e333333-0000-4000-8000-0000000000a1'),
  'after the case is resumed the reasons are still in the notes');

reset role;
select pg_temp.ok((select count(*) = 2 from public.change_log where record_id = '7e333333-0000-4000-8000-0000000000a1'
                   and field = 'notes' and note = 'Hold reason added to the notes'
                   and changed_by = '7e111111-0000-4000-8000-000000000002'),
  'each added line is in the history under the person''s name');

-- a script load (nobody signed in) is not touched; full notes do not refuse a hold reason
select pg_temp.act_as(null);
update public.cases set hold_reason = 'From a sheet' where id = '7e333333-0000-4000-8000-0000000000a1';
select pg_temp.ok((select count(*) = 2 from regexp_matches(pg_temp.notes(), 'Hold reason:', 'g')), 'a script load adds no line');
update public.cases set notes = repeat('x', 4990) where id = '7e333333-0000-4000-8000-0000000000a1';
set local role authenticated;
select pg_temp.act_as('7e111111-0000-4000-8000-000000000002');
select public.pm_update_case('7e333333-0000-4000-8000-0000000000a1', (select status from public.cases where id = '7e333333-0000-4000-8000-0000000000a1'), repeat('x', 4990), 'A reason that does not fit', null);
select pg_temp.ok((select hold_reason = 'A reason that does not fit' and char_length(notes) = 4990 from public.cases where id = '7e333333-0000-4000-8000-0000000000a1'),
  'notes that are full: the reason is saved in its box and the notes are left as they are');

rollback;

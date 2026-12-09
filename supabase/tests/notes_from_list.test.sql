-- Plan 045 (0052): a note added to a case from the cases list, and the
-- contractors offered as a filter. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/notes_from_list.test.sql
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
create or replace function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % was allowed', p_what;
end $$;
create or replace function pg_temp.notes(p_case text) returns text language sql as $$
  select notes from public.cases where id = ('f6333333-0000-4000-8000-00000000000' || p_case)::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('f6111111-0000-4000-8000-000000000001', 'nfl-admin@test.local', '{"full_name":"Nfl Admin"}'),
  ('f6111111-0000-4000-8000-000000000002', 'nfl-pm@test.local', '{"full_name":"Nfl PM"}'),
  ('f6111111-0000-4000-8000-000000000003', 'nfl-other@test.local', '{"full_name":"Nfl Other"}'),
  ('f6111111-0000-4000-8000-000000000004', 'nfl-viewer@test.local', '{"full_name":"Nfl Viewer"}');
update public.profiles set role = 'admin' where id = 'f6111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('f6111111-0000-4000-8000-000000000002', 'f6111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('f6222222-0000-4000-8000-000000000001', 'Nfl PM T', 'f6111111-0000-4000-8000-000000000002'),
  ('f6222222-0000-4000-8000-000000000002', 'Nfl Other T', 'f6111111-0000-4000-8000-000000000003');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, stream,
                          category, status, scope_of_work, amount_before_vat_egp, notes, is_legacy) values
  ('f6333333-0000-4000-8000-000000000001', 'GS', 974000001, 975000001, 'NFL-U1', 'Client 1', 'after_delivery', 'works', 'in_progress', 'SOG', 100000, 'An old note', false),
  ('f6333333-0000-4000-8000-000000000002', 'GS', 974000002, 975000002, 'NFL-U2', 'Client 2', 'after_delivery', 'works', 'in_progress', 'SOG', 100000, null, false),
  ('f6333333-0000-4000-8000-000000000003', 'GS', 974000003, 975000003, 'NFL-U3', 'Client 3', 'after_delivery', 'works', 'completed', 'SOG', 100000, null, true);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('f6333333-0000-4000-8000-000000000001', 'f6222222-0000-4000-8000-000000000001', 'current', current_date),
  ('f6333333-0000-4000-8000-000000000002', 'f6222222-0000-4000-8000-000000000002', 'current', current_date),
  ('f6333333-0000-4000-8000-000000000003', 'f6222222-0000-4000-8000-000000000001', 'current', current_date);
insert into public.agreements (finance_system, agreement_id, case_id, subcontractor, total)
  values ('GS', 973000001, 'f6333333-0000-4000-8000-000000000001', 'Nfl Contractor A', 1000),
         ('GS', 973000002, 'f6333333-0000-4000-8000-000000000002', 'Nfl Contractor B', 1000);

set local role authenticated;

-- ================= the PM, on their own case
select pg_temp.act_as('f6111111-0000-4000-8000-000000000002');
select public.add_case_note('f6333333-0000-4000-8000-000000000001', '  Client asked   for a new tile  ');
select pg_temp.ok(pg_temp.notes('1') ~ '^\[\d\d \w{3} \d{4} · Nfl PM\] Client asked for a new tile\nAn old note$',
  'the note goes on top, dated and named, above the old notes');
select pg_temp.refused($$select public.add_case_note('f6333333-0000-4000-8000-000000000002', 'Not my case')$$,
  'a PM cannot add a note to a case they do not hold');
select pg_temp.refused($$select public.add_case_note('f6333333-0000-4000-8000-000000000003', 'Legacy case')$$,
  'a PM cannot add a note to a legacy case');
select pg_temp.refused($$select public.add_case_note('f6333333-0000-4000-8000-000000000001', ' ')$$,
  'an empty note is refused');
select pg_temp.ok((select array_agg(c) = array['Nfl Contractor A'] from public.list_case_contractors() c where c like 'Nfl %'),
  'a PM is offered the contractors of their own cases only');

-- ================= the viewer
select pg_temp.act_as('f6111111-0000-4000-8000-000000000004');
select pg_temp.refused($$select public.add_case_note('f6333333-0000-4000-8000-000000000001', 'A viewer note')$$,
  'a viewer cannot add a note');

-- ================= the admin
select pg_temp.act_as('f6111111-0000-4000-8000-000000000001');
select public.add_case_note('f6333333-0000-4000-8000-000000000001', 'Agreed in the meeting');
select pg_temp.ok(pg_temp.notes('1') like '[%· Nfl Admin] Agreed in the meeting' || E'\n' || '[%· Nfl PM] Client asked%',
  'the admin''s note goes above the PM''s');
select public.add_case_note('f6333333-0000-4000-8000-000000000003', 'Closed out');
select pg_temp.ok(pg_temp.notes('3') like '[%] Closed out', 'the admin adds a note to a legacy case');
select pg_temp.ok((select count(*) = 2 from change_log where record_id = 'f6333333-0000-4000-8000-000000000001'
    and field = 'notes' and changed_by is not null),
  'each note is kept in the change history under its author');
select pg_temp.ok((select count(*) = 2 from public.list_case_contractors() c where c like 'Nfl %'),
  'the admin is offered every contractor');
select pg_temp.refused($$select public.add_case_note('f6333333-0000-4000-8000-000000000002', repeat('x', 1001))$$,
  'a note over 1,000 characters is refused');

rollback;

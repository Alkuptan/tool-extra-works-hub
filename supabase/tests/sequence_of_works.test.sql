-- Sequence of works (0038): a case's planned dates follow another case of the
-- same unit, by the kind of link, with no mobilization added; only an admin
-- sets or removes it; Before Delivery targets are measured to the planned
-- finish as revised. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/sequence_of_works.test.sql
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
declare v_rows integer;
begin
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  if p_sql ~* '^\s*(update|delete)' and v_rows = 0 then
    raise notice 'ok   % (no rows affected)', p_what;
    return;
  end if;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('5e111111-0000-4000-8000-000000000001', 'sq-admin@test.local', '{"full_name":"SQ Admin"}'),
  ('5e111111-0000-4000-8000-000000000002', 'sq-pm@test.local', '{"full_name":"SQ PM"}'),
  ('5e111111-0000-4000-8000-000000000003', 'sq-viewer@test.local', '{"full_name":"SQ Viewer"}');
update public.profiles set role = 'admin' where id = '5e111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '5e111111-0000-4000-8000-000000000002';

insert into public.units (unit_code, status, delivery_date) values
  ('SQ-U1', 'Not Ready Not due', '2027-12-31'), ('SQ-U2', 'Not Ready Not due', '2027-12-31');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set, duration_days) values
  -- a: the first works, planned by hand 1 Mar → 30 Apr 2027
  ('5e333333-0000-4000-8000-0000000000a1', 'GS', 990900001, 'SQ-U1', 'before_delivery', 'works', 'in_progress', 1000000, 1140000, '2027-03-01', '2027-04-30', 60),
  -- b: the works that follow, 30 days, no dates of its own
  ('5e333333-0000-4000-8000-0000000000b1', 'GS', 990900002, 'SQ-U1', 'before_delivery', 'works', 'not_started', 1000000, 1140000, null, null, 30),
  -- c: another unit
  ('5e333333-0000-4000-8000-0000000000c1', 'GS', 990900003, 'SQ-U2', 'before_delivery', 'works', 'not_started', 1000000, 1140000, null, null, 30);

-- the unit's own built area: its target is measured to its planned finish (0046)
update public.cases set scope_of_work = 'Unit Extension' where id::text like '5e333333-%';

create or replace function pg_temp.b() returns public.case_overview language sql as $$
  select * from public.case_overview where id = '5e333333-0000-4000-8000-0000000000b1'
$$;

-- ================= who may set it
set local role authenticated;
select pg_temp.act_as('5e111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, 'by a PM')$$,
  'a project manager setting a sequence of works');
select pg_temp.refused($$insert into public.case_links (case_id, predecessor_id, relation) values ('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS')$$,
  'a project manager writing a link directly');
select pg_temp.act_as('5e111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, 'by a viewer')$$,
  'a viewer setting a sequence of works');

-- ================= the rules of a link
select pg_temp.act_as('5e111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000b1', 'FS', 0, 'itself')$$,
  'a case following itself');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000c1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, 'other unit')$$,
  'a case following a case of another unit');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'XX', 0, 'bad kind')$$,
  'a kind of link that does not exist');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, '')$$,
  'a link with no reason');

-- ================= finish to start: the day after, no mobilization
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, 'follows the first works');
select pg_temp.ok((select planned_start = '2027-05-01' from pg_temp.b()),
  'finish to start: starts the day after the other finishes, with no 30 days added');
select pg_temp.ok((select planned_finish = '2027-05-31' from pg_temp.b()),
  'finish to start: finishes its own duration later');
select pg_temp.ok((select count(*) = 1 from public.change_log where record_id = '5e333333-0000-4000-8000-0000000000b1' and field = 'sequence_of_works'),
  'setting the sequence is in the history');
select pg_temp.refused($$select public.set_case_link('5e333333-0000-4000-8000-0000000000a1', '5e333333-0000-4000-8000-0000000000b1', 'FS', 0, 'a circle')$$,
  'two cases following each other');

-- it moves by itself when the first case moves
reset role;
update public.cases set planned_finish_set = '2027-05-20' where id = '5e333333-0000-4000-8000-0000000000a1';
set local role authenticated;
select pg_temp.act_as('5e111111-0000-4000-8000-000000000001');
select pg_temp.ok((select planned_start = '2027-05-21' from pg_temp.b()),
  'the following case moves when the first case''s planned finish moves');

-- ================= the other kinds, and a gap
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 10, 'ten days between');
select pg_temp.ok((select planned_start = '2027-05-31' from pg_temp.b()), 'finish to start with a gap of 10 days');
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'SS', 0, 'together');
select pg_temp.ok((select planned_start = '2027-03-01' and planned_finish = '2027-03-31' from pg_temp.b()),
  'start to start: starts with the other');
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FF', 0, 'end together');
select pg_temp.ok((select planned_finish = '2027-05-20' and planned_start = '2027-04-20' from pg_temp.b()),
  'finish to finish: finishes with the other, starting its own duration before');
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'SF', -1, 'before the other starts');
select pg_temp.ok((select planned_finish = '2027-02-28' from pg_temp.b()),
  'start to finish: finishes the day before the other starts');
select pg_temp.ok((select count(*) = 1 from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1'),
  'a case follows one case at a time');

-- a date set by hand still wins
reset role;
update public.cases set planned_start_set = '2027-06-15' where id = '5e333333-0000-4000-8000-0000000000b1';
select pg_temp.ok((select planned_start = '2027-06-15' from pg_temp.b()), 'a start set by hand wins over the sequence');
update public.cases set planned_start_set = null where id = '5e333333-0000-4000-8000-0000000000b1';
set local role authenticated;

-- ================= targets: Before Delivery is measured to the planned finish
select pg_temp.act_as('5e111111-0000-4000-8000-000000000001');
select public.set_case_link('5e333333-0000-4000-8000-0000000000b1', '5e333333-0000-4000-8000-0000000000a1', 'FS', 0, 'back to finish to start');
select public.generate_targets('2027-03-01');
select pg_temp.ok(
  (select deadline_date = '2027-05-20' from public.case_targets where month = '2027-03-01' and case_id = '5e333333-0000-4000-8000-0000000000a1'),
  'a Before Delivery target is measured to the case''s planned finish, not the unit''s delivery date');
select pg_temp.ok(
  (select deadline_date = '2027-06-20' from public.case_targets where month = '2027-03-01' and case_id = '5e333333-0000-4000-8000-0000000000b1'),
  'the following case''s target is measured to its date after the sequence');
select pg_temp.ok(
  (select t.deadline_date = coalesce(o.max_planned, '2027-12-31') from public.case_targets t
     join public.case_overview o on o.id = t.case_id
   where t.month = '2027-03-01' and t.case_id = '5e333333-0000-4000-8000-0000000000c1'),
  'a case with no planned finish falls back to the delivery date');

-- ================= who reads and who removes
select pg_temp.act_as('5e111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 1 from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1'), 'a viewer reads the sequence');
select pg_temp.refused($$delete from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1'$$, 'a viewer removing a sequence');
select pg_temp.act_as('5e111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from public.case_links), 'a project manager does not see the sequence of a case that is not theirs');
select pg_temp.refused($$delete from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1'$$, 'a project manager removing a sequence');
select pg_temp.refused($$update public.case_links set lag_days = 99 where case_id = '5e333333-0000-4000-8000-0000000000b1'$$, 'a project manager changing a sequence');

select pg_temp.act_as('5e111111-0000-4000-8000-000000000001');
delete from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1';
select pg_temp.ok((select count(*) = 0 from public.case_links where case_id = '5e333333-0000-4000-8000-0000000000b1'), 'an admin removes the sequence');
select pg_temp.ok((select count(*) = 1 from public.change_log where record_id = '5e333333-0000-4000-8000-0000000000b1' and field = 'sequence_of_works' and new_value is null),
  'removing the sequence is in the history');

rollback;

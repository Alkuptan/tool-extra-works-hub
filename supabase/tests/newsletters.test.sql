-- Unit newsletters (0017, docs/SPEC.md → thing 17): which cases a newsletter
-- reads, and who may see and change what. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/newsletters.test.sql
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

-- people: admin, PM who holds NL-U1, another PM, viewer
insert into auth.users (id, email, raw_user_meta_data) values
  ('b7111111-0000-4000-8000-000000000001', 'nl-admin@test.local', '{"full_name":"NL Admin"}'),
  ('b7111111-0000-4000-8000-000000000002', 'nl-pm@test.local', '{"full_name":"NL PM"}'),
  ('b7111111-0000-4000-8000-000000000003', 'nl-other@test.local', '{"full_name":"NL Other"}'),
  ('b7111111-0000-4000-8000-000000000004', 'nl-viewer@test.local', '{"full_name":"NL Viewer"}');
update public.profiles set role = 'admin' where id = 'b7111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
 where id in ('b7111111-0000-4000-8000-000000000002', 'b7111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('b7222222-0000-4000-8000-000000000002', 'NL PM', 'b7111111-0000-4000-8000-000000000002'),
  ('b7222222-0000-4000-8000-000000000003', 'NL Other', 'b7111111-0000-4000-8000-000000000003');

insert into public.units (id, unit_code, project, delivery_date) values
  ('b7333333-0000-4000-8000-000000000001', 'NL-U1', 'Test Zone', '2027-06-30'),
  ('b7333333-0000-4000-8000-000000000002', 'NL-U2', 'Test Zone', '2027-06-30');

insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, stream,
                          category, record_class, status, scope_of_work, total_incl_vat_egp, actual_finish) values
  -- NL-U1 (written in a different case and with spaces: still matched)
  ('b7444444-0000-4000-8000-000000000001', 'GS', 981000001, 982000001, ' nl-u1 ', 'Ms. Test', 'after_delivery', 'works', 'active', 'in_progress', 'SOG', 114000, null),
  ('b7444444-0000-4000-8000-000000000002', 'RE', 981000002, 982000002, 'NL-U1', 'Ms. Test', 'before_delivery', 'works', 'active', 'not_started', 'Pool', 228000, null),
  -- never on a newsletter: fees, VOID, historic, completed long ago
  ('b7444444-0000-4000-8000-000000000004', 'GS', 981000004, 982000004, 'NL-U1', 'Ms. Test', 'after_delivery', 'works', 'active', 'void', 'SOG', 1000, null),
  ('b7444444-0000-4000-8000-000000000005', 'GS', 981000005, 982000005, 'NL-U1', 'Ms. Test', 'after_delivery', 'works', 'historic', 'completed', 'SOG', 1000, '2020-01-01'),
  ('b7444444-0000-4000-8000-000000000006', 'GS', 981000006, 982000006, 'NL-U1', 'Ms. Test', 'after_delivery', 'works', 'active', 'completed', 'SOG', 1000, null),
  -- completed last week: still on, so the final newsletter can go
  ('b7444444-0000-4000-8000-000000000007', 'GS', 981000007, 982000007, 'NL-U1', 'Ms. Test', 'after_delivery', 'works', 'active', 'completed', 'SOG', 1000, current_date - 7),
  -- NL-U2 belongs to the other PM
  ('b7444444-0000-4000-8000-000000000008', 'GS', 981000008, 982000008, 'NL-U2', 'Mr. Else', 'after_delivery', 'works', 'active', 'in_progress', 'SOG', 1000, null);

insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, fee_type, status, total_incl_vat_egp)
values ('b7444444-0000-4000-8000-000000000003', 'GS', 981000003, 'NL-U1', 'after_delivery', 'fees', 'other', 'fees', 1000);

insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('b7444444-0000-4000-8000-000000000001', 'b7222222-0000-4000-8000-000000000002', 'current', current_date),
  ('b7444444-0000-4000-8000-000000000002', 'b7222222-0000-4000-8000-000000000002', 'current', current_date),
  ('b7444444-0000-4000-8000-000000000007', 'b7222222-0000-4000-8000-000000000002', 'current', current_date),
  ('b7444444-0000-4000-8000-000000000008', 'b7222222-0000-4000-8000-000000000003', 'current', current_date);

set local role authenticated;

-- ================= which cases a newsletter reads
select pg_temp.act_as('b7111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 3 from newsletter_quotations where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'a unit''s newsletter reads its open Works cases and one completed last week; not fees, VOID, historic or old completed');
select pg_temp.ok((select invoice_value = 114000 and project_status = 'In Progress' and include_in_newsletter
                   from newsletter_quotations where id = 'b7444444-0000-4000-8000-000000000001'),
  'the amount is the invoice total (the sheet''s Value Of Invoice); a case starts ticked');
select pg_temp.ok((select not include_in_newsletter from newsletter_quotations where id = 'b7444444-0000-4000-8000-000000000007'),
  'a completed case starts unticked');
select pg_temp.ok((select has_after_delivery and has_before_delivery from newsletter_unit_index
                   where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'the unit knows it has After and Before Delivery cases');

-- ================= a PM: own units only
select pg_temp.act_as('b7111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from newsletter_unit_index), 'a PM sees only units where they hold a case');
select pg_temp.ok(public.can_write_nl_unit('b7333333-0000-4000-8000-000000000001'), 'a PM may change their own unit''s newsletter');
select pg_temp.ok(not public.can_write_nl_unit('b7333333-0000-4000-8000-000000000002'), 'but not another PM''s');
insert into newsletter_units (unit_id, display_name, patch) values ('b7333333-0000-4000-8000-000000000001', 'Test Unit 1', 'Patch 1');
select pg_temp.ok((select patch_changed_at is not null from newsletter_units where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'a PM saves their unit''s settings; the patch date is stamped');
select pg_temp.refused($$insert into newsletter_units (unit_id, display_name) values ('b7333333-0000-4000-8000-000000000002', 'Nope')$$,
  'a PM cannot change another PM''s unit');
insert into newsletter_case_ticks (case_id, include) values ('b7444444-0000-4000-8000-000000000002', false);
select pg_temp.ok((select not include_in_newsletter from newsletter_quotations where id = 'b7444444-0000-4000-8000-000000000002'),
  'a PM unticks their own case');
select pg_temp.refused($$insert into newsletter_case_ticks (case_id, include) values ('b7444444-0000-4000-8000-000000000008', false)$$,
  'a PM cannot tick another PM''s case');
insert into gantt_schedules (id, case_id, row_label) values ('b7555555-0000-4000-8000-000000000001', 'b7444444-0000-4000-8000-000000000001', 'Works');
insert into gantt_activities (schedule_id, name, start_date, finish_date) values
  ('b7555555-0000-4000-8000-000000000001', 'Excavation', '2026-11-01', '2026-11-20');
select pg_temp.ok((select count(*) = 1 from gantt_activities), 'a PM builds a timeline on their own case');
select pg_temp.refused($$insert into gantt_schedules (case_id) values ('b7444444-0000-4000-8000-000000000008')$$,
  'a PM cannot build a timeline on another PM''s case');
insert into unit_photos (unit_id, storage_path, is_selected) values
  ('b7333333-0000-4000-8000-000000000001', 'b7333333-0000-4000-8000-000000000001/a.jpg', true);
select pg_temp.refused($$insert into unit_photos (unit_id, storage_path) values ('b7333333-0000-4000-8000-000000000002', 'x/b.jpg')$$,
  'a PM cannot add photos to another PM''s unit');
select pg_temp.refused($$insert into editions (footer_date, created_by) values (current_date, 'b7111111-0000-4000-8000-000000000002')$$,
  'a PM cannot open a cycle');
update mail_settings set subject_template = 'Hacked';
update newsletter_templates set overrides = '{"x":1}';
select pg_temp.ok((select subject_template <> 'Hacked' from mail_settings), 'a PM cannot change the email wording');
select pg_temp.ok((select count(*) = 0 from newsletter_templates where overrides ? 'x'), 'nor the master designs');
select pg_temp.refused($$select public.storage_usage()$$, 'a PM cannot see the storage used');

-- ================= the admin opens a cycle; the PM records an export
select pg_temp.act_as('b7111111-0000-4000-8000-000000000001');
insert into editions (id, footer_date, created_by)
values ('b7666666-0000-4000-8000-000000000001', current_date, 'b7111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) >= 0 from public.storage_usage()), 'an admin sees the storage used');
select pg_temp.act_as('b7111111-0000-4000-8000-000000000002');
insert into edition_units (edition_id, unit_id, snapshot, exported_at)
values ('b7666666-0000-4000-8000-000000000001', 'b7333333-0000-4000-8000-000000000001', '{}', now());
select pg_temp.ok((select count(*) = 1 from edition_units), 'a PM records an export of their own unit in the cycle');

-- ================= a viewer reads everything, changes nothing
select pg_temp.act_as('b7111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) >= 2 from newsletter_unit_index
                   where unit_id in ('b7333333-0000-4000-8000-000000000001', 'b7333333-0000-4000-8000-000000000002')),
  'a viewer sees every unit');
select pg_temp.ok((select count(*) = 1 from unit_photos where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'and its photos');
select pg_temp.ok(not public.can_write_nl_unit('b7333333-0000-4000-8000-000000000001'), 'a viewer cannot change a newsletter');
select pg_temp.refused($$insert into newsletter_units (unit_id, display_name) values ('b7333333-0000-4000-8000-000000000002', 'Nope')$$,
  'a viewer cannot save a unit''s settings');
update newsletter_units set display_name = 'Viewer was here';
select pg_temp.ok((select display_name = 'Test Unit 1' from newsletter_units where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'a viewer''s edit changes nothing');

-- ================= 0059: who reads a unit's newsletter rows, asked once per read
-- the list my_nl_unit_ids() must be exactly the units pm_reads_unit() accepts
create or replace function pg_temp.same_units() returns boolean language sql as $$
  select not exists (select u.id from public.units u where public.pm_reads_unit(u.id)
                     except select x from public.my_nl_unit_ids() x)
     and not exists (select x from public.my_nl_unit_ids() x where x is not null
                     except select u.id from public.units u where public.pm_reads_unit(u.id))
$$;
create or replace function pg_temp.rows_of(p_unit uuid) returns integer language sql as $$
  select (select count(*) from public.newsletter_units where unit_id = p_unit)::integer
       + (select count(*) from public.unit_photos where unit_id = p_unit)::integer
       + (select count(*) from public.edition_units where unit_id = p_unit)::integer
$$;

select pg_temp.act_as('b7111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.same_units(), 'PM: the list of units is the per-unit answer');
select pg_temp.ok((select array_agg(x) = array['b7333333-0000-4000-8000-000000000001'::uuid] from public.my_nl_unit_ids() x),
  'PM: the list is their one unit (a case written " nl-u1 " still finds it)');
select pg_temp.ok(pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 3,
  'PM reads their unit''s settings, photo and export');

select pg_temp.act_as('b7111111-0000-4000-8000-000000000003');
select pg_temp.ok(pg_temp.same_units(), 'other PM: the list of units is the per-unit answer');
select pg_temp.ok(pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 0,
  'another PM reads nothing of a unit they hold no case on');
update newsletter_units set display_name = 'Other was here';
delete from unit_photos;

select pg_temp.act_as('b7111111-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 3,
  'the admin reads every unit''s rows, and the other PM''s edit and delete changed nothing');
select pg_temp.ok((select display_name = 'Test Unit 1' from newsletter_units where unit_id = 'b7333333-0000-4000-8000-000000000001'),
  'the settings are as they were');

select pg_temp.act_as('b7111111-0000-4000-8000-000000000004');
select pg_temp.ok(pg_temp.same_units() and pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 3,
  'a viewer holds no unit and still reads every unit''s rows');

-- the other PM becomes the team leader of the PM who holds NL-U1
reset role;
insert into public.teams (name, leader_name, leader_email) values ('NL Team', 'NL Other', 'nl-other@test.local');
update public.project_managers set team = 'NL Team' where id = 'b7222222-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.act_as('b7111111-0000-4000-8000-000000000003');
select pg_temp.ok(pg_temp.same_units(), 'team leader: the list of units is the per-unit answer');
select pg_temp.ok((select count(*) = 2 from public.my_nl_unit_ids()), 'team leader: their own unit and the team''s');
select pg_temp.ok(pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 3,
  'a team leader reads the rows of a unit their team holds');

-- a case that ends: the unit leaves the list
reset role;
update public.assignments set to_date = current_date
 where pm_id = 'b7222222-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.act_as('b7111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.same_units() and pg_temp.rows_of('b7333333-0000-4000-8000-000000000001') = 0,
  'a PM whose assignments ended reads the unit''s rows no more');

rollback;

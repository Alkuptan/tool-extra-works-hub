-- Targets, plan 040 (0046): the progress a case started the month with, the two
-- Before Delivery rules by scope, a held target, reset / recalculate for chosen
-- PMs and after issue, and progress on cases with no target. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/targets_rules.test.sql
begin;
set local app.schedule_today = '2026-04-05';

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
create or replace function pg_temp.c(p_case text) returns uuid language sql as $$
  select ('7a333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
create or replace function pg_temp.t(p_case text) returns public.month_targets language sql as $$
  select * from public.month_targets where month = '2026-04-01' and case_id = pg_temp.c(p_case)
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a111111-0000-4000-8000-000000000001', 'tr-admin@test.local', '{"full_name":"TR Admin"}'),
  ('7a111111-0000-4000-8000-000000000002', 'tr-pm-a@test.local', '{"full_name":"TR PM A"}'),
  ('7a111111-0000-4000-8000-000000000003', 'tr-pm-b@test.local', '{"full_name":"TR PM B"}');
update public.profiles set role = 'admin' where id = '7a111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('7a111111-0000-4000-8000-000000000002', '7a111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('7a222222-0000-4000-8000-00000000000a', 'TR PM A', '7a111111-0000-4000-8000-000000000002'),
  ('7a222222-0000-4000-8000-00000000000b', 'TR PM B', '7a111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, team) values
  ('7a222222-0000-4000-8000-00000000000c', 'TR PM RE', 'RE');

insert into public.units (unit_code, status, delivery_date) values
  ('TR-FAR', 'Not Ready Not due', '2026-12-31'),   -- 9 months from April
  ('TR-NEAR', 'Not Ready Not due', '2026-08-31'),  -- 5 months
  ('TR-LATE', 'Not Ready Not due', '2026-02-28');  -- passed
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  (pg_temp.c('e1'), 'GS', 990700001, 'TR-FAR', 'before_delivery', 'works', 'in_progress', 'Unit Extension', 1000000, 1140000, '2026-01-01', '2026-07-31'),
  (pg_temp.c('e2'), 'GS', 990700002, 'TR-FAR', 'before_delivery', 'works', 'not_started', 'Outdoor Room', 1000000, 1140000, '2026-01-01', '2026-07-31'),
  -- built area, past its planned finish, nothing done yet
  (pg_temp.c('e3'), 'GS', 990700011, 'TR-LATE', 'before_delivery', 'works', 'not_started', 'Interiors', 1000000, 1140000, '2025-10-01', '2026-01-31'),
  (pg_temp.c('f1'), 'RE', 990700012, 'TR-FAR', 'before_delivery', 'works', 'in_progress', 'Unit Extension', 1000000, 1140000, '2026-01-01', '2026-07-31'),
  (pg_temp.c('f2'), 'RE', 990700013, 'TR-NEAR', 'before_delivery', 'works', 'not_started', 'Landscape', 1000000, 1140000, null, null),
  -- nobody holds this one
  (pg_temp.c('c1'), 'GS', 990700014, null, 'after_delivery', 'works', 'in_progress', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  (pg_temp.c('b1'), 'GS', 990700003, 'TR-FAR', 'before_delivery', 'works', 'not_started', 'Swimming Pool', 1000000, 1140000, null, null),
  (pg_temp.c('b2'), 'GS', 990700004, 'TR-FAR', 'before_delivery', 'works', 'in_progress', 'Swimming Pool', 1000000, 1140000, null, null),
  (pg_temp.c('b3'), 'GS', 990700005, 'TR-NEAR', 'before_delivery', 'works', 'not_started', 'Landscape', 1000000, 1140000, null, null),
  (pg_temp.c('b4'), 'GS', 990700006, 'TR-LATE', 'before_delivery', 'works', 'in_progress', 'SOG', 1000000, 1140000, null, null),
  -- After Delivery, line 1 Mar → 31 May: 60 of 91 days by 30 April
  (pg_temp.c('a1'), 'GS', 990700007, null, 'after_delivery', 'works', 'in_progress', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  (pg_temp.c('a2'), 'GS', 990700008, null, 'after_delivery', 'works', 'in_progress', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  (pg_temp.c('a3'), 'GS', 990700009, null, 'after_delivery', 'works', 'in_progress', null, 1000000, 1140000, '2026-03-01', '2026-05-31');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('e1'), '2026-03-28', 0.2, 'migration', '2026-03-28'),
  (pg_temp.c('b2'), '2026-03-28', 0.1, 'migration', '2026-03-28'),
  (pg_temp.c('f1'), '2026-03-28', 0.1, 'migration', '2026-03-28'),
  (pg_temp.c('c1'), '2026-03-28', 0.2, 'migration', '2026-03-28'),
  (pg_temp.c('b4'), '2026-03-28', 0.4, 'migration', '2026-03-28'),
  (pg_temp.c('a1'), '2026-03-28', 0.2, 'migration', '2026-03-28'),
  -- typed in the tool on 3 April: this month's own progress, not its start
  (pg_temp.c('a1'), '2026-03-28', 0.5, 'tool', '2026-04-03 10:00+02'),
  (pg_temp.c('a2'), '2026-03-28', 0.2, 'migration', '2026-03-28'),
  (pg_temp.c('a3'), '2026-03-28', 0.2, 'migration', '2026-03-28');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('a1'), '7a222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  (pg_temp.c('a2'), '7a222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  (pg_temp.c('a3'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('e1'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('e2'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('e3'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('b2'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('b3'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  (pg_temp.c('b4'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01'),
  -- the RE team's own rule: f1 a pool with progress far from delivery, f2 a landscape near delivery not started
  (pg_temp.c('f1'), '7a222222-0000-4000-8000-00000000000c', 'current', '2026-03-01'),
  (pg_temp.c('f2'), '7a222222-0000-4000-8000-00000000000c', 'current', '2026-03-01');
-- only these cases take part
update public.cases set record_class = 'historic' where id::text not like '7a333333-%';

set local role authenticated;
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select public.generate_targets('2026-04-01');

-- ================= the progress the month started with
select pg_temp.ok((select current_poc = 0.2 and round(final_pct, 3) = 0.459 and poc_now = 0.5 from pg_temp.t('a1')),
  'the target starts from the progress before the 1st (20%), not what the PM typed during the month (50%)');

-- ================= Before Delivery, the unit''s own built area
select pg_temp.ok((select deadline_date = '2026-07-31' and round(final_pct, 3) = 0.2 from pg_temp.t('e1')),
  'unit extension with progress: 80% left over April–July, its planned finish (4 months) = 20 points');
select pg_temp.ok((select final_pct = 0 from pg_temp.t('e2')),
  'outdoor room with no progress yet: no target');

select pg_temp.ok((select final_pct = 0 from pg_temp.t('e3')),
  'interiors past their end with no progress yet: still no target');

-- ================= Before Delivery, pools / landscape / SOG and the rest
select pg_temp.ok((select final_pct = 0 from pg_temp.t('b1')),
  'pool, more than six months before delivery, not started: no target');
select pg_temp.ok((select deadline_date = '2026-12-31' and round(final_pct, 3) = 0.1 from pg_temp.t('b2')),
  'pool, more than six months before delivery, started: 90% left over the 9 months to delivery = 10 points');
select pg_temp.ok((select round(final_pct, 3) = 0.2 from pg_temp.t('b3')),
  'landscape inside the six months, not started: 100% over the 5 months to delivery = 20 points');
select pg_temp.ok((select round(final_pct, 3) = 0.6 from pg_temp.t('b4')),
  'delivery passed: the whole remainder (60 points)');

-- ================= the RE team, and a case nobody holds
select pg_temp.ok((select deadline_date = '2026-12-31' and round(final_pct, 3) = 0.1 from pg_temp.t('f1')),
  'RE team, with progress: 90% left over the 9 months to the delivery (not its own planned finish) = 10 points');
select pg_temp.ok((select final_pct = 0 from pg_temp.t('f2')),
  'RE team, no progress yet: no target, even inside the six months');
select pg_temp.ok((select final_pct = 0 from pg_temp.t('c1')), 'a case with no PM gets no target');

-- ================= a held target
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_target_hold(pg_temp.c('a2'), true, 'by a PM')$$, 'a PM cannot hold a target');
select pg_temp.refused($$select public.recalculate_targets('2026-04-01', null)$$, 'a PM cannot recalculate targets');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.set_target_hold(pg_temp.c('a2'), true, '')$$, 'holding a target needs a note');
select public.set_target_hold(pg_temp.c('a2'), true, 'Client asked to wait');
select pg_temp.ok((select final_pct = 0 and target_hold and target_hold_note = 'Client asked to wait' from pg_temp.t('a2')),
  'a held case has no target, at once, and the list says why');
select public.generate_targets('2026-04-01');
select pg_temp.ok((select final_pct = 0 and target_hold from pg_temp.t('a2')), 'it stays at nothing when the month is generated again');
select public.set_target_hold(pg_temp.c('a2'), false, null);
select pg_temp.ok((select round(final_pct, 3) = 0.459 and not target_hold from pg_temp.t('a2')),
  'released: it gets its target back at once');

-- ================= recalculate for chosen PMs, also after issue
select public.override_target('2026-04-01', pg_temp.c('a2'), 0.05, 'PM A agreed less');
select public.override_target('2026-04-01', pg_temp.c('a3'), 0.07, 'PM B agreed less');
select public.issue_targets('2026-04-01');
select public.recalculate_targets('2026-04-01', array['7a222222-0000-4000-8000-00000000000a']::uuid[]);
select pg_temp.ok((select override_pct is null and round(final_pct, 3) = 0.459 from pg_temp.t('a2')),
  'recalculated for PM A: their case is worked out again, the hand-typed target cleared');
select pg_temp.ok((select final_pct = 0.07 from pg_temp.t('a3')), 'PM B''s case is untouched');
select pg_temp.ok((select status = 'issued' from target_months where month = '2026-04-01'),
  'the month stays issued');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 2 from month_targets where month = '2026-04-01'),
  'PM A sees their new targets at once');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select public.recalculate_targets('2026-04-01', null);
select pg_temp.ok((select override_pct is null from pg_temp.t('a3')), 'reset for everyone: a fresh set, no hand-typed targets');
-- ================= the requirement is the total: dates above it are brought down
-- Before Delivery from the dates: 200,000 + 100,000 + 200,000 + 600,000 + 100,000 (RE) = 1,200,000
select public.set_target_requirement('2026-04-01', 'before_delivery', 600000);
select public.recalculate_targets('2026-04-01', null);
select pg_temp.ok((select round(sum(final_egp)) = 600000 from month_targets
                   where month = '2026-04-01' and stream = 'before_delivery'),
  'dates give more than the requirement: the stream adds up to the requirement exactly');
select pg_temp.ok((select round(deadline_pct, 3) = 0.2 and round(final_pct, 3) = 0.1 and raised_pct < 0 from pg_temp.t('e1')),
  'every case comes down in the same proportion (here half); the figure from the dates is kept');
select pg_temp.ok((select round(final_pct, 3) = 0.3 from pg_temp.t('b4')), 'the late case too: 60 points become 30');
select pg_temp.ok((select round(final_pct, 3) = 0.459 from pg_temp.t('a1')),
  'After Delivery has no requirement here: untouched');
select public.set_target_hold(pg_temp.c('b3'), true, 'Hold this one');
select public.set_target_hold(pg_temp.c('b3'), false, null);
select pg_temp.ok((select round(final_pct, 3) = 0.1 from pg_temp.t('b3')),
  'one case worked out again takes the same proportion as the rest of its stream');

-- ================= dates below the requirement: the extra is spread in proportion
-- After Delivery from the dates: a1, a2, a3 at 459,016 each = 1,377,049 (c1 has no PM)
select public.set_target_requirement('2026-04-01', 'after_delivery', 1650000);
select public.recalculate_targets('2026-04-01', null);
select pg_temp.ok((select round(sum(final_egp)) = 1650000 from month_targets
                   where month = '2026-04-01' and stream = 'after_delivery'),
  'dates give less than the requirement: the stream is raised to it exactly');
select pg_temp.ok((select count(*) = 3 and min(round(final_pct, 3)) = 0.55 and max(round(final_pct, 3)) = 0.55
                   from month_targets where month = '2026-04-01' and stream = 'after_delivery' and final_pct > 0),
  'the extra is shared by the three started cases alike (46 points become 55), none pushed to 100%');
select pg_temp.ok((select final_pct = 0 from pg_temp.t('c1')), 'the case with no PM is still not raised');
-- more than they can all take: each stops at 100% and the rest is the gap
select public.set_target_requirement('2026-04-01', 'after_delivery', 5000000);
select public.recalculate_targets('2026-04-01', null);
select pg_temp.ok((select count(*) = 3 and min(round(current_poc + final_pct, 3)) = 1 and max(round(current_poc + final_pct, 3)) = 1
                   from month_targets where month = '2026-04-01' and stream = 'after_delivery' and final_pct > 0),
  'a requirement beyond what is left: every started case goes to 100% and no further');

set local app.schedule_today = '2026-05-02';
select pg_temp.refused($$select public.recalculate_targets('2026-04-01', null)$$, 'a month that has ended is not recalculated');
set local app.schedule_today = '2026-04-05';

-- ================= progress on a case with no target
reset role;
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  (pg_temp.c('d1'), 'GS', 990700010, null, 'after_delivery', 'works', 'in_progress', 500000, 570000, '2026-04-02', '2026-06-30');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('d1'), '7a222222-0000-4000-8000-00000000000a', 'current', '2026-04-02');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('d1'), '2026-04-04', 0.3, 'tool', '2026-04-04 10:00+02');
set local role authenticated;
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 1 and min(poc_start) = 0 and min(poc_now) = 0.3 and min(pm_names) = 'TR PM A'
                   from public.month_extra_progress('2026-04-01')),
  'a case added mid-month with progress is listed beside the targets: 30 points gained, no target');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 0 from public.month_extra_progress('2026-04-01')),
  'another PM does not see it');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from public.month_extra_progress('2026-04-01')), 'its own PM does');

-- ================= 0061: the targets list and the extra progress over the saved figures
create or replace function pg_temp.twins_agree(p_who text) returns void language plpgsql as $$
begin
  perform pg_temp.ok(public.case_figures_settle(1000000), p_who || ': the saved figures are settled');
  perform pg_temp.ok(
    not exists (select * from public.month_targets except select * from public.month_targets_saved)
    and not exists (select * from public.month_targets_saved except select * from public.month_targets),
    p_who || ': month_targets_saved is month_targets, row for row');
  perform pg_temp.ok(
    not exists (select * from public.month_extra_progress('2026-04-01') except select * from public.month_extra_progress_saved('2026-04-01'))
    and not exists (select * from public.month_extra_progress_saved('2026-04-01') except select * from public.month_extra_progress('2026-04-01')),
    p_who || ': month_extra_progress_saved is month_extra_progress, row for row');
end $$;

select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select pg_temp.twins_agree('admin');
select pg_temp.ok((select count(*) = 1 and min(poc_now) = 0.3 and min(pm_names) = 'TR PM A'
                   from public.month_extra_progress_saved('2026-04-01')),
  'admin: the saved list has the case added mid-month, with its PM');
select pg_temp.ok((select count(*) > 0 from public.month_targets_saved where month = '2026-04-01'),
  'admin: the saved targets list has the month''s targets');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000003');
select pg_temp.twins_agree('PM B');
select pg_temp.ok((select count(*) = 0 from public.month_extra_progress_saved('2026-04-01')),
  'PM B: another PM''s case is not on the saved list either');
select pg_temp.ok(
  (select count(*) from public.month_targets_saved) = (select count(*) from public.month_targets)
  and not exists (select 1 from public.month_targets_saved t
                  where not ('7a222222-0000-4000-8000-00000000000b'::uuid = any (t.pm_ids))),
  'PM B: the saved targets list holds their own cases only');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.twins_agree('PM A');
select pg_temp.ok((select count(*) = 1 from public.month_extra_progress_saved('2026-04-01')), 'PM A: their own case is');

-- ================= 0076: a case with no stream counts too
reset role;
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  (pg_temp.c('d2'), 'GS', 990700099, null, null, 'works', 'in_progress', 200000, 228000, '2026-04-02', '2026-06-30');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('d2'), '7a222222-0000-4000-8000-00000000000a', 'current', '2026-04-02');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('d2'), '2026-04-04', 0.85, 'tool', '2026-04-04 11:00+02');
set local role authenticated;
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 2 and count(*) filter (where stream is null and poc_now = 0.85) = 1
                   from public.month_extra_progress('2026-04-01')),
  'a case with no stream and progress this month is listed too (it was left out)');
select pg_temp.twins_agree('PM A, a case with no stream');
select pg_temp.ok((select count(*) filter (where stream is null) = 1 from public.month_extra_progress_saved('2026-04-01')),
  'and on the saved list');

rollback;

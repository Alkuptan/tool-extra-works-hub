-- Monthly PM targets (0013, docs/SPEC.md → thing 11): the deadline part for
-- each stream, the raise to meet the requirement, overrides, issuing, who sees
-- what, and actual revenue from two months of finance files. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/targets.test.sql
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
create or replace function pg_temp.t(p_case text) returns public.month_targets language sql as $$
  select * from public.month_targets
  where month = '2026-04-01' and case_id = ('f3333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('f1111111-0000-4000-8000-000000000001', 'tgt-admin@test.local', '{"full_name":"Tgt Admin"}'),
  ('f1111111-0000-4000-8000-000000000002', 'tgt-pm@test.local', '{"full_name":"Tgt PM"}'),
  ('f1111111-0000-4000-8000-000000000003', 'tgt-viewer@test.local', '{"full_name":"Tgt Viewer"}');
update public.profiles set role = 'admin' where id = 'f1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'f1111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('f2222222-0000-4000-8000-000000000002', 'Tgt PM', 'f1111111-0000-4000-8000-000000000002');

insert into public.units (unit_code, status, delivery_date) values ('TGT-BD', 'Not Ready Not due', '2026-09-30');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  -- a1: 20% done, line Mar 1 → May 31: should be at 60 of 91 days by Apr 30
  ('f3333333-0000-4000-8000-0000000000a1', 'GS', 990800001, null, 'after_delivery', 'works', 'in_progress', 1000000, 1140000, '2026-03-01', '2026-05-31'),
  -- a2: 50% done, its Max Planned (Mar 15) has passed: owes the rest
  ('f3333333-0000-4000-8000-0000000000a2', 'GS', 990800002, null, 'after_delivery', 'works', 'in_progress', 1000000, 1140000, '2026-02-01', '2026-03-15'),
  -- a3: not started, long line to Dec 31
  ('f3333333-0000-4000-8000-0000000000a3', 'GS', 990800003, null, 'after_delivery', 'works', 'not_started', 1000000, 1140000, '2026-03-01', '2026-12-31'),
  -- b1: Before Delivery, 10% done, delivery in September, planned finish in August: 5 months left
  ('f3333333-0000-4000-8000-0000000000b1', 'RE', 990800004, 'TGT-BD', 'before_delivery', 'works', 'in_progress', 600000, 684000, null, null),
  -- excluded: on hold
  ('f3333333-0000-4000-8000-0000000000c1', 'GS', 990800005, null, 'after_delivery', 'works', 'not_started', 1000000, 1140000, '2026-03-01', '2026-05-31');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('f3333333-0000-4000-8000-0000000000a1', '2026-03-28', 0.2, 'migration', '2026-04-01'),
  ('f3333333-0000-4000-8000-0000000000a2', '2026-03-28', 0.5, 'migration', '2026-04-01'),
  ('f3333333-0000-4000-8000-0000000000b1', '2026-03-28', 0.1, 'migration', '2026-04-01');
select set_config('app.hold_flow', 'on', true);
update public.cases set status = 'hold' where id = 'f3333333-0000-4000-8000-0000000000c1';
select set_config('app.hold_flow', '', true);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('f3333333-0000-4000-8000-0000000000a1', 'f2222222-0000-4000-8000-000000000002', 'current', '2026-03-01');
-- a case nobody holds gets no target (0047): the others belong to a PM with no sign-in
insert into public.project_managers (id, name) values ('f2222222-0000-4000-8000-000000000009', 'Tgt Other PM');
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
select id, 'f2222222-0000-4000-8000-000000000009', 'current', '2026-03-01' from public.cases
where id::text like 'f3333333-%' and id <> 'f3333333-0000-4000-8000-0000000000a1';

-- Only the cases above take part: everything else is set aside for this
-- (rolled-back) test, so the requirement arithmetic is exact.
update public.cases set record_class = 'historic' where id::text not like 'f3333333-%';

set local role authenticated;

select pg_temp.act_as('f1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.generate_targets('2026-04-01')$$, 'a PM cannot generate targets');

-- ================= generate (admin), requirement AD 2,000,000
select pg_temp.act_as('f1111111-0000-4000-8000-000000000001');
select public.set_target_requirement('2026-04-01', 'after_delivery', 2000000);
select public.generate_targets('2026-04-01');

select pg_temp.ok((select round(deadline_pct, 3) = 0.459 from pg_temp.t('a1')),
  'AD deadline: 60/91 of the line by month end = 66%, minus 20% done = 46 points');
select pg_temp.ok((select round(deadline_pct, 3) = 0.5 from pg_temp.t('a2')),
  'AD past Max Planned: owes its whole remainder (50 points)');
select pg_temp.ok((select round(deadline_pct, 3) = 0.150 from pg_temp.t('b1')),
  'BD (not the built area): 90% left over April–September, the delivery month (6 months) = 15 points');
select pg_temp.ok((select count(*) = 0 from month_targets where month = '2026-04-01'
                   and case_id = 'f3333333-0000-4000-8000-0000000000c1'),
  'a case on hold gets no target');

select pg_temp.ok((select round(raised_pct, 3) = 0.341 and round(current_poc + final_pct, 3) = 1 from pg_temp.t('a1')),
  'raised to meet the requirement: a1 goes to 100%');
select pg_temp.ok((select raised_pct = 0 from pg_temp.t('a2')), 'a2 has no room left to raise');
select pg_temp.ok((select raised_pct = 0 from pg_temp.t('a3')), 'a3 has not started: not raised');
select pg_temp.ok((select round(2000000 - sum(final_egp)) = 503279 from month_targets
                   where month = '2026-04-01' and stream = 'after_delivery'),
  'what cannot be met is the gap: 2M − (800,000 + 500,000 + 196,721) = EGP 503,279');

-- override, then issue
select pg_temp.refused($$select public.override_target('2026-04-01', 'f3333333-0000-4000-8000-0000000000a3', 0.1, '')$$,
  'an override needs a note');
select public.override_target('2026-04-01', 'f3333333-0000-4000-8000-0000000000a3', 0.1, 'Contractor mobilised early');
select pg_temp.ok((select final_pct = 0.1 and round(proposal_pct, 3) = 0.197 from pg_temp.t('a3')),
  'the override is the final target; the proposal is kept');

-- the PM sees nothing before the month is issued
select pg_temp.act_as('f1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from month_targets where month = '2026-04-01'),
  'a PM sees no draft targets');

select pg_temp.act_as('f1111111-0000-4000-8000-000000000001');
select public.issue_targets('2026-04-01');
-- an issued month is corrected until it ends (0046); after that it is fixed
set local app.schedule_today = '2026-05-02';
select pg_temp.refused($$select public.generate_targets('2026-04-01')$$, 'an issued month that has ended cannot be regenerated');
select pg_temp.refused($$select public.override_target('2026-04-01', 'f3333333-0000-4000-8000-0000000000a3', 0.2, 'later change')$$,
  'an issued month that has ended cannot be overridden');
set local app.schedule_today = '2026-04-05';

select pg_temp.act_as('f1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 and min(case_ref) = 'GS-990800001' from month_targets where month = '2026-04-01'),
  'after issue, the PM sees their own case only');
select pg_temp.ok((select count(*) = 0 from target_requirements), 'a PM never sees the requirement');

select pg_temp.act_as('f1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 4 from month_targets where month = '2026-04-01'), 'a viewer sees every target');
select pg_temp.ok((select count(*) = 0 from target_requirements),
  'a viewer does not see the requirement while finance is hidden');

-- ================= actual revenue from two months of finance files
select pg_temp.act_as('f1111111-0000-4000-8000-000000000001');
select public.import_finance('GS', 'AD Deferred as of Oct 01, 2026.xlsx', '2026-10-01',
  '[{"key": 990800001, "amount": 1140000, "remaining": 800000}, {"key": 990800002, "amount": 1140000, "remaining": 100000}]');
select public.import_finance('GS', 'AD Deferred as of Nov 01, 2026.xlsx', '2026-11-01',
  '[{"key": 990800001, "amount": 1140000, "remaining": 500000}, {"key": 990800003, "amount": 1140000, "remaining": 1000000}]');
select pg_temp.ok((select round(actual_incl_vat) = 300000 and round(actual_before_vat) = 263158
                   from case_actuals where month = '2026-10-01' and key_id = 990800001),
  'October actual = 800k − 500k = 300k incl. VAT = 263,158 before VAT');
select pg_temp.ok((select round(actual_incl_vat) = 100000 from case_actuals where month = '2026-10-01' and key_id = 990800002),
  'a line gone from the newer file was fully recognised (its last 100k)');
select pg_temp.ok((select round(actual_incl_vat) = 140000 from case_actuals where month = '2026-10-01' and key_id = 990800003),
  'a line new in the newer file starts from its full amount (1.14M − 1M)');

rollback;

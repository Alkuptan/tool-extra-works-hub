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
  ('ae111111-0000-4000-8000-000000000001', 'dh-admin@test.local', '{"full_name":"DH Admin"}'),
  ('ae111111-0000-4000-8000-000000000002', 'dh-pm@test.local', '{"full_name":"DH PM"}'),
  ('ae111111-0000-4000-8000-000000000003', 'dh-viewer@test.local', '{"full_name":"DH Viewer"}'),
  ('ae111111-0000-4000-8000-000000000004', 'dh-pm2@test.local', '{"full_name":"DH Other PM"}');
update public.profiles set role = 'admin' where id = 'ae111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in ('ae111111-0000-4000-8000-000000000002', 'ae111111-0000-4000-8000-000000000004');
insert into public.project_managers (id, name, profile_id) values
  ('ae222222-0000-4000-8000-000000000001', 'DH PM', 'ae111111-0000-4000-8000-000000000002'),
  ('ae222222-0000-4000-8000-000000000002', 'DH Other PM', 'ae111111-0000-4000-8000-000000000004');
insert into public.units (id, unit_code) values
  ('ae444444-0000-4000-8000-000000000001', 'ZZD-61'), ('ae444444-0000-4000-8000-000000000002', 'ZZD-62');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp) values
  ('ae333333-0000-4000-8000-000000000001', 'GS', 990600001, 'ZZD-61', 'after_delivery', 'works', 'in_progress', 100000),
  ('ae333333-0000-4000-8000-000000000002', 'GS', 990600002, 'ZZD-62', 'after_delivery', 'works', 'in_progress', 200000),
  ('ae333333-0000-4000-8000-000000000003', 'GS', 990600003, 'ZZD-61', 'after_delivery', 'works', 'not_started', 50000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('ae333333-0000-4000-8000-000000000001', 'ae222222-0000-4000-8000-000000000001', 'current', '2026-03-11'),
  ('ae333333-0000-4000-8000-000000000003', 'ae222222-0000-4000-8000-000000000001', 'current', '2026-03-11'),
  ('ae333333-0000-4000-8000-000000000002', 'ae222222-0000-4000-8000-000000000002', 'current', '2026-03-11');

-- progress: a sheet figure from last month, then figures typed this month
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('ae333333-0000-4000-8000-000000000001', date_trunc('month', public.schedule_today())::date - 20, 0.2, 'migration', now() - interval '3 hours'),
  ('ae333333-0000-4000-8000-000000000001', date_trunc('week', public.schedule_today())::date, 0.5, 'tool', now() - interval '1 hour'),
  -- a sheet figure dated this month is this month's progress, whenever it was loaded
  ('ae333333-0000-4000-8000-000000000002', date_trunc('month', public.schedule_today())::date, 0.4, 'migration', now() - interval '2 hours');

set local role authenticated;

-- ================= progress gained this month
select pg_temp.act_as('ae111111-0000-4000-8000-000000000001');
select pg_temp.ok((select poc_start = 0.2 and poc_now = 0.5 and achieved_pct = 0.3 and achieved_egp = 30000 and target_pct is null
                   from case_month_progress where case_id = 'ae333333-0000-4000-8000-000000000001'),
  'the month starts from the last figure dated before the 1st; the gain is the difference, in % and EGP');
select pg_temp.ok((select poc_start = 0 and achieved_pct = 0.4 and achieved_egp = 80000
                   from case_month_progress where case_id = 'ae333333-0000-4000-8000-000000000002'),
  'a sheet figure dated this month counts as gained this month');
select pg_temp.ok((select poc_start = 0 and poc_now = 0 and achieved_egp = 0
                   from case_month_progress where case_id = 'ae333333-0000-4000-8000-000000000003'),
  'a case with no progress has gained nothing');

select pg_temp.act_as('ae111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) from case_month_progress where case_id in
                    ('ae333333-0000-4000-8000-000000000001', 'ae333333-0000-4000-8000-000000000002', 'ae333333-0000-4000-8000-000000000003')) = 2,
  'a PM reads the month''s progress of their own cases only');

-- ================= with an issued target, the start is the figure the target was made from
reset role;
insert into public.target_months (month, status, generation) values (date_trunc('month', public.schedule_today())::date, 'draft', 7)
  on conflict (month) do update set status = 'draft', generation = 7;
insert into public.case_targets (month, generation, case_id, stream, amount_before_vat_egp, current_poc, deadline_pct)
  values (date_trunc('month', public.schedule_today())::date, 7, 'ae333333-0000-4000-8000-000000000001', 'after_delivery', 100000, 0.3, 0.4);
set local role authenticated;
select pg_temp.act_as('ae111111-0000-4000-8000-000000000001');
select pg_temp.ok((select poc_start = 0.2 and target_pct is null from case_month_progress where case_id = 'ae333333-0000-4000-8000-000000000001'),
  'a draft target does not move the start');
select pg_temp.ok((select poc_now = 0.5 and current_poc = 0.3 and final_pct = 0.4 from month_targets
                   where case_id = 'ae333333-0000-4000-8000-000000000001' and month = date_trunc('month', public.schedule_today())::date),
  'the Targets list carries the progress at the start and the progress now');
reset role;
update public.target_months set status = 'issued' where month = date_trunc('month', public.schedule_today())::date;
set local role authenticated;
select pg_temp.act_as('ae111111-0000-4000-8000-000000000002');
select pg_temp.ok((select poc_start = 0.3 and achieved_pct = 0.2 and achieved_egp = 20000 and target_pct = 0.4 and target_egp = 40000
                   from case_month_progress where case_id = 'ae333333-0000-4000-8000-000000000001'),
  'once issued, the gain is counted from the figure the target was worked out from');

-- ================= a newsletter hold is a mark on the newsletter only
select pg_temp.refused($$insert into newsletter_units (unit_id, hold_reason, hold_since) values ('ae444444-0000-4000-8000-000000000002', 'Not my unit', current_date)$$,
  'a PM cannot hold the newsletter of another PM''s unit');
insert into newsletter_units (unit_id, hold_reason, hold_since, hold_by)
  values ('ae444444-0000-4000-8000-000000000001', 'Client is away until January', current_date, 'ae111111-0000-4000-8000-000000000002')
  on conflict (unit_id) do update set hold_reason = excluded.hold_reason, hold_since = excluded.hold_since, hold_by = excluded.hold_by;
select pg_temp.ok((select hold_reason = 'Client is away until January' from newsletter_units where unit_id = 'ae444444-0000-4000-8000-000000000001'),
  'a PM puts the newsletter of their own unit on hold, with a reason');
select pg_temp.ok((select count(*) from cases where unit_code = 'ZZD-61' and status = 'hold') = 0
              and (select count(*) from case_requests where case_id in ('ae333333-0000-4000-8000-000000000001', 'ae333333-0000-4000-8000-000000000003')) = 0,
  'the cases are untouched: no status change, no hold record');
select pg_temp.refused($$update newsletter_units set hold_reason = 'x' where unit_id = 'ae444444-0000-4000-8000-000000000001'$$,
  'a hold needs a real reason');
select pg_temp.act_as('ae111111-0000-4000-8000-000000000003');
select pg_temp.refused($$update newsletter_units set hold_reason = null where unit_id = 'ae444444-0000-4000-8000-000000000001'$$,
  'a viewer cannot take the hold off');
select pg_temp.act_as('ae111111-0000-4000-8000-000000000001');
update newsletter_units set hold_reason = null, hold_since = null, hold_by = null where unit_id = 'ae444444-0000-4000-8000-000000000001';
select pg_temp.ok((select hold_reason is null from newsletter_units where unit_id = 'ae444444-0000-4000-8000-000000000001'),
  'an admin takes the hold off');

rollback;

-- Plan 068 step 1 (0077): the progress a case starts the month with is kept,
-- everything on Targets starts from it, and a PM lowers a figure down to it
-- and no further. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/month_start.test.sql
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
create or replace function pg_temp.c(p_case text) returns uuid language sql as $$
  select ('6e333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
-- the month that is running, and a day in the month before it
create or replace function pg_temp.m() returns date language sql as $$
  select date_trunc('month', public.schedule_today())::date
$$;
create or replace function pg_temp.before() returns date language sql as $$
  select (pg_temp.m() - 10)
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('6e111111-0000-4000-8000-000000000001', 'ms-admin@test.local', '{"full_name":"MS Admin"}'),
  ('6e111111-0000-4000-8000-000000000002', 'ms-pm@test.local', '{"full_name":"MS PM"}'),
  ('6e111111-0000-4000-8000-000000000003', 'ms-pm2@test.local', '{"full_name":"MS PM Two"}');
update public.profiles set role = 'admin' where id = '6e111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in ('6e111111-0000-4000-8000-000000000002', '6e111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('6e222222-0000-4000-8000-00000000000a', 'MS PM', '6e111111-0000-4000-8000-000000000002'),
  ('6e222222-0000-4000-8000-00000000000b', 'MS PM Two', '6e111111-0000-4000-8000-000000000003');

insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  (pg_temp.c('a1'), 'GS', 990900001, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000000, 1140000, pg_temp.m() - 30, pg_temp.m() + 60),
  (pg_temp.c('b1'), 'GS', 990900002, 'after_delivery', 'works', 'not_started', 'Pergola', 500000, 570000, pg_temp.m() - 30, pg_temp.m() + 60);
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select pg_temp.c(x), '6e222222-0000-4000-8000-00000000000a', 'current', pg_temp.m() - 30 from unnest(array['a1','b1']) x;
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('a1'), pg_temp.before(), 0.2, 'migration', pg_temp.before());
update public.cases set record_class = 'historic' where id::text not like '6e333333-%';
delete from public.month_poc_start where month = pg_temp.m();

-- ================= the snapshot
select pg_temp.ok(public.month_start_take(pg_temp.m()) = 2, 'the snapshot takes every works case in the register');
select pg_temp.ok((select poc = 0.2 from public.month_poc_start where month = pg_temp.m() and case_id = pg_temp.c('a1'))
                  and (select poc = 0 from public.month_poc_start where month = pg_temp.m() and case_id = pg_temp.c('b1')),
  'with the last figure dated before the 1st, 0 for a case with none');
-- a sheet loaded later with a date in the month before
insert into public.poc_updates (case_id, week_start, poc, source) values (pg_temp.c('a1'), pg_temp.before(), 0.25, 'migration');
select pg_temp.ok(public.month_start_take(pg_temp.m()) = 0 and public.month_start_poc(pg_temp.c('a1'), pg_temp.m()) = 0.2,
  'taken once: a figure loaded later with an earlier date does not move the start');
-- a case that comes into the register after the snapshot
insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work, amount_before_vat_egp, total_incl_vat_egp) values
  (pg_temp.c('b2'), 'GS', 990900003, 'after_delivery', 'works', 'in_progress', 'Pergola', 300000, 342000);
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('b2'), pg_temp.before(), 0.4, 'migration', pg_temp.before());
select pg_temp.ok(public.month_start_poc(pg_temp.c('b2'), pg_temp.m()) = 0.4 and public.month_start_poc(pg_temp.c('b1'), pg_temp.m()) = 0,
  'a case added after the snapshot starts from its last figure dated before the 1st');

-- ================= targets start from the snapshot
set local role authenticated;
select pg_temp.act_as('6e111111-0000-4000-8000-000000000001');
select public.generate_targets(pg_temp.m());
select pg_temp.ok((select current_poc = 0.2 from public.month_targets where month = pg_temp.m() and case_id = pg_temp.c('a1')),
  'a target is worked out from the snapshot (0.2), not from the figure loaded later (0.25)');
select pg_temp.ok((select poc_start = 0.2 from public.case_month_progress where case_id = pg_temp.c('a1')),
  'the gain of the month is counted from the snapshot');

-- ================= who reads it
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 2 from public.month_poc_start where month = pg_temp.m()), 'a PM reads the start of their own cases');
select pg_temp.refused($$insert into public.month_poc_start (month, case_id, poc) values (pg_temp.m() - interval '1 month', pg_temp.c('a1'), 0)$$,
  'and cannot write one');
select pg_temp.refused($$update public.month_poc_start set poc = 0 where case_id = pg_temp.c('a1')$$, 'or change one');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 0 from public.month_poc_start where month = pg_temp.m()), 'another PM reads none of them');

-- ================= lowering a figure
select pg_temp.refused($$select public.record_poc(pg_temp.c('a1'), 0.22, 'not my case')$$, 'another PM cannot lower it');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select public.record_poc(pg_temp.c('a1'), 0.5);
select pg_temp.refused($$select public.record_poc(pg_temp.c('a1'), 0.3)$$, 'its PM cannot lower a figure without a reason');
select public.record_poc(pg_temp.c('a1'), 0.3, 'typed 50 by mistake');
select pg_temp.ok((select poc_current = 0.3 from public.case_latest_poc where case_id = pg_temp.c('a1')),
  'its PM lowers a figure of this month, with a reason');
select pg_temp.ok((select achieved_pct = 0.1 from public.case_month_progress where case_id = pg_temp.c('a1')),
  'what the month gained follows: 30% now from 20% at the start');
select pg_temp.refused($$select public.record_poc(pg_temp.c('a1'), 0.19, 'lower than the start')$$,
  'but not below what the case started the month with');
select public.record_poc(pg_temp.c('a1'), 0.2, 'back to the start');
select pg_temp.ok((select poc_current = 0.2 from public.case_latest_poc where case_id = pg_temp.c('a1')), 'down to the start itself is allowed');
-- progress with no target starts from the snapshot too
select public.record_poc(pg_temp.c('b1'), 0.6);
select pg_temp.ok((select poc_start = 0 and poc_now = 0.6 from public.month_extra_progress(pg_temp.m()) where case_id = pg_temp.c('b1'))
                  and (select poc_start = 0 and poc_now = 0.6 from public.month_extra_progress_saved(pg_temp.m()) where case_id = pg_temp.c('b1')),
  'progress on a case with no target is counted from its start, on both lists');
select public.record_poc(pg_temp.c('b1'), 0, 'entered on the wrong case');
select pg_temp.ok((select status = 'not_started' from public.cases where id = pg_temp.c('b1'))
                  and not exists (select 1 from public.month_extra_progress(pg_temp.m()) where case_id = pg_temp.c('b1')),
  'lowered back to 0%: Not started again, and nothing counted for it');

-- the admin lowers below the start, with a reason, as before
select pg_temp.act_as('6e111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.record_poc(pg_temp.c('a1'), 0.1)$$, 'the admin needs a reason too');
select public.record_poc(pg_temp.c('a1'), 0.1, 'measured again on site');
select pg_temp.ok((select poc_current = 0.1 from public.case_latest_poc where case_id = pg_temp.c('a1')),
  'the admin lowers below the start of the month');
select pg_temp.ok((select achieved_pct = 0 from public.case_month_progress where case_id = pg_temp.c('a1')),
  'a figure under the start counts as nothing gained, never as a loss');

-- ================= 0078: below the start of the month is asked of the admin
-- (a1 is at 10% after the admin's correction; its month started at 20%)
select public.record_poc(pg_temp.c('a1'), 0.6, 'back up');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.request_lower_poc(pg_temp.c('a1'), 0.1, 'not my case')$$, 'another PM cannot ask');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.request_lower_poc(pg_temp.c('a1'), 0.1, '')$$, 'a request needs a reason');
select pg_temp.refused($$select public.request_lower_poc(pg_temp.c('a1'), 0.7, 'higher')$$, 'a figure that is not lower is not a request');
select pg_temp.refused($$select public.request_lower_poc(pg_temp.c('a1'), 0.3, 'within the month')$$,
  'a figure the PM may save themselves is not a request');
select public.request_lower_poc(pg_temp.c('a1'), 0.1, 'the works were measured again');
select pg_temp.ok((select count(*) = 1 and min(new_poc) = 0.1 from public.case_requests
                   where case_id = pg_temp.c('a1') and status = 'waiting' and kind = 'lower_progress'),
  'the PM asks for a figure below the start: it waits for the admin');
select pg_temp.ok((select poc_current = 0.6 from public.case_latest_poc where case_id = pg_temp.c('a1')), 'nothing changes while it waits');
select pg_temp.refused($$select public.request_lower_poc(pg_temp.c('a1'), 0.05, 'again')$$, 'one request waits at a time');
select pg_temp.refused($$select public.decide_case_request((select id from public.case_requests where case_id = pg_temp.c('a1') and status = 'waiting'), true, null, 'ok by me')$$,
  'a PM cannot approve it');
-- rejected: nothing changes
select pg_temp.act_as('6e111111-0000-4000-8000-000000000001');
select public.decide_case_request((select id from public.case_requests where case_id = pg_temp.c('a1') and status = 'waiting'), false, null, 'not agreed');
select pg_temp.ok((select poc_current = 0.6 from public.case_latest_poc where case_id = pg_temp.c('a1'))
                  and (select count(*) = 1 from public.case_requests where case_id = pg_temp.c('a1') and status = 'rejected'),
  'rejected: the progress stays');
-- approved: the figure is recorded
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select public.request_lower_poc(pg_temp.c('a1'), 0.1, 'the works were measured again');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000001');
select public.decide_case_request((select id from public.case_requests where case_id = pg_temp.c('a1') and status = 'waiting'), true, null, 'agreed on site');
select pg_temp.ok((select poc_current = 0.1 from public.case_latest_poc where case_id = pg_temp.c('a1'))
                  and (select reason like 'Approved request: %' from public.poc_updates where case_id = pg_temp.c('a1') order by entered_at desc limit 1)
                  and (select count(*) = 1 from public.case_requests where case_id = pg_temp.c('a1') and status = 'approved'),
  'approved: the lower figure is recorded with the PM''s reason');
-- the case moved under the figure meanwhile: approving would raise it
select public.record_poc(pg_temp.c('a1'), 0.5, 'up again');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select public.request_lower_poc(pg_temp.c('a1'), 0.15, 'third time');
select pg_temp.act_as('6e111111-0000-4000-8000-000000000001');
select public.record_poc(pg_temp.c('a1'), 0.12, 'admin correction meanwhile');
select pg_temp.refused($$select public.decide_case_request((select id from public.case_requests where case_id = pg_temp.c('a1') and status = 'waiting'), true, null, 'agreed')$$,
  'a request the case has already passed cannot be approved (it would raise the progress)');
-- the earlier kinds still work
select pg_temp.act_as('6e111111-0000-4000-8000-000000000002');
select public.request_case_change(pg_temp.c('b1'), 'finish_date', 'planned', (pg_temp.m() + 90), 'late materials');
select pg_temp.ok((select count(*) = 1 from public.case_requests where case_id = pg_temp.c('b1') and kind = 'finish_date' and status = 'waiting'),
  'a new finish date is asked as before');

rollback;

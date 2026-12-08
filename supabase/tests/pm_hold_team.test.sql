-- Plan 038 (0044): a PM holds / resumes their own case without the admin; a
-- team leader reads their team's cases and (0045) acts on them too. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pm_hold_team.test.sql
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
create or replace function pg_temp.st(p_case text) returns public.case_status language sql as $$
  select status from public.cases where id = ('d4333333-0000-4000-8000-00000000000' || p_case)::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('d4111111-0000-4000-8000-000000000001', 'lead@test.local', '{"full_name":"Team Lead"}'),
  ('d4111111-0000-4000-8000-000000000002', 'mate@test.local', '{"full_name":"Team Mate"}'),
  ('d4111111-0000-4000-8000-000000000003', 'other@test.local', '{"full_name":"Other PM"}'),
  ('d4111111-0000-4000-8000-000000000004', 'viewer4@test.local', '{"full_name":"A Viewer"}');
update public.profiles set role = 'project_manager'
  where id in ('d4111111-0000-4000-8000-000000000001', 'd4111111-0000-4000-8000-000000000002',
               'd4111111-0000-4000-8000-000000000003');
insert into public.teams (name, leader_name, leader_email) values
  ('Test Team X', 'Somebody Else Typed', 'LEAD@test.local'),
  ('Test Team Y', null, null);
insert into public.project_managers (id, name, profile_id, team) values
  ('d4222222-0000-4000-8000-000000000001', 'Team Lead T', 'd4111111-0000-4000-8000-000000000001', 'Test Team X'),
  ('d4222222-0000-4000-8000-000000000002', 'Team Mate T', 'd4111111-0000-4000-8000-000000000002', 'Test Team X'),
  ('d4222222-0000-4000-8000-000000000003', 'Other PM T', 'd4111111-0000-4000-8000-000000000003', 'Test Team Y');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, stream,
                          category, status, scope_of_work, amount_before_vat_egp) values
  ('d4333333-0000-4000-8000-000000000001', 'GS', 994000001, 995000001, 'TEAM-U1', 'Client 1', 'after_delivery', 'works', 'in_progress', 'SOG', 100000),
  ('d4333333-0000-4000-8000-000000000002', 'GS', 994000002, 995000002, 'TEAM-U2', 'Client 2', 'after_delivery', 'works', 'in_progress', 'SOG', 100000),
  ('d4333333-0000-4000-8000-000000000003', 'GS', 994000003, 995000003, 'TEAM-U3', 'Client 3', 'after_delivery', 'works', 'not_started', 'SOG', 100000),
  ('d4333333-0000-4000-8000-000000000004', 'GS', 994000004, 995000004, 'TEAM-U4', 'Client 4', 'after_delivery', 'works', 'completed', 'SOG', 100000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('d4333333-0000-4000-8000-000000000001', 'd4222222-0000-4000-8000-000000000001', 'current', current_date),
  ('d4333333-0000-4000-8000-000000000002', 'd4222222-0000-4000-8000-000000000002', 'current', current_date),
  ('d4333333-0000-4000-8000-000000000003', 'd4222222-0000-4000-8000-000000000003', 'current', current_date),
  ('d4333333-0000-4000-8000-000000000004', 'd4222222-0000-4000-8000-000000000002', 'current', current_date);

set local role authenticated;

-- ================= the PM's own hold
select pg_temp.act_as('d4111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 2 from cases where id::text like 'd4333333-%'),
  'a team mate sees only their own cases');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', true, '')$$,
  'a hold needs a reason');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000001', true, 'not mine')$$,
  'a PM cannot hold a case they do not hold');
select pg_temp.refused($$select public.record_poc('d4333333-0000-4000-8000-000000000001', 0.5)$$,
  'a team mate cannot record progress on the leader''s case');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000004', true, 'already done')$$,
  'a completed case cannot go on hold');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', false, 'not on hold')$$,
  'a case that is not on hold cannot be resumed');
-- an older request for a hold is waiting for the admin: it is overtaken
select public.request_case_change('d4333333-0000-4000-8000-000000000002', 'hold', null, null, 'Asked the old way');
select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', true, 'Client travelling');
select pg_temp.ok(pg_temp.st('2') = 'hold', 'the PM puts their own case on hold, with no approval');
select pg_temp.ok((select shift = 'both' and status_before = 'in_progress' and ended_on is null
                   from case_holds where case_id = 'd4333333-0000-4000-8000-000000000002'),
  'the hold is recorded and will move both finish dates');
select pg_temp.ok((select hold_reason = 'Client travelling' from cases where id = 'd4333333-0000-4000-8000-000000000002'),
  'the reason becomes the hold reason');
select pg_temp.ok((select count(*) = 0 from case_requests
                   where case_id = 'd4333333-0000-4000-8000-000000000002' and status = 'waiting'),
  'nothing is left waiting for the admin');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', true, 'again')$$,
  'a case on hold cannot be held again');
-- the status after a hold follows the progress (0051): this case has some
reset role;
insert into public.poc_updates (case_id, week_start, poc, source) values ('d4333333-0000-4000-8000-000000000002', public.week_start_of(current_date), 0.3, 'tool');
set local role authenticated;
select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', false, 'Client back');
select pg_temp.ok(pg_temp.st('2') = 'in_progress', 'the PM takes it off hold: back to In progress');
select pg_temp.ok((select count(*) = 2 from case_requests
                   where case_id = 'd4333333-0000-4000-8000-000000000002' and status = 'direct'),
  'both moves are in the case''s history');

-- ================= the team leader reads the team
select pg_temp.act_as('d4111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 3 from cases where id::text like 'd4333333-%'),
  'the leader sees their own case and the team mate''s, not the other team''s');
select pg_temp.ok((select count(*) = 1 from case_holds where case_id = 'd4333333-0000-4000-8000-000000000002'),
  'and the mate''s holds');
-- 0045: the leader acts on the team's cases too
select public.record_poc('d4333333-0000-4000-8000-000000000002', 0.5);
select pg_temp.ok((select poc = 0.5 from poc_updates where case_id = 'd4333333-0000-4000-8000-000000000002'
                   order by entered_at desc limit 1),
  'the leader records progress on a team mate''s case');
select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', true, 'Leader holds for the mate');
select pg_temp.ok(pg_temp.st('2') = 'hold', 'the leader puts a team mate''s case on hold');
select pg_temp.ok((select requested_by = 'd4111111-0000-4000-8000-000000000001' from case_requests
                   where case_id = 'd4333333-0000-4000-8000-000000000002' order by requested_at desc limit 1),
  'and it is recorded under the leader''s own name');
select public.pm_set_hold('d4333333-0000-4000-8000-000000000002', false, 'Back to work');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000003', true, 'other team')$$,
  'the leader cannot touch another team''s case');
select pg_temp.refused($$select public.record_poc('d4333333-0000-4000-8000-000000000003', 0.5)$$,
  'nor record progress on it');
select public.pm_set_hold('d4333333-0000-4000-8000-000000000001', true, 'Leader holds their own');
select pg_temp.ok(pg_temp.st('1') = 'hold', 'the leader holds their own case');

-- ================= everyone else
select pg_temp.act_as('d4111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 1 from cases where id::text like 'd4333333-%'),
  'a PM of another team sees only their own');
select pg_temp.act_as('d4111111-0000-4000-8000-000000000004');
select pg_temp.refused($$select public.pm_set_hold('d4333333-0000-4000-8000-000000000003', true, 'viewer try')$$,
  'a viewer cannot put a case on hold');

rollback;

-- Due actions sorted and counted in the database (0064, plan 061 step 2):
-- one made-up case per rule lands in its box and no other, the numbers follow
-- the caller's read rules and the chosen PM, and the saved figures give the
-- same answer as the live calculation. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/due_actions.test.sql
begin;
set local app.schedule_today = '2026-04-08';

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
  select ('8b333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
-- the boxes one case is in, as the caller reads them
create or replace function pg_temp.boxes(p_case text, p_saved boolean default false) returns text language sql as $$
  select coalesce(string_agg(k, ',' order by k), '')
  from unnest(array['no_pm', 'not_set_up', 'no_contractual_duration', 'no_planned_duration',
                    'stale_progress', 'delayed', 'at_100', 'welcome_email_due', 'handover_email_due',
                    'request_waiting', 'no_client_email', 'no_paid_date', 'placeholder']) k
  where exists (
    select 1 from jsonb_array_elements(public.due_actions(p_saved, null, k) -> 'rows') r
    where (r ->> 'id')::uuid = pg_temp.c(p_case))
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('8b111111-0000-4000-8000-000000000001', 'da-admin@test.local', '{"full_name":"DA Admin"}'),
  ('8b111111-0000-4000-8000-000000000002', 'da-pm@test.local', '{"full_name":"DA PM"}'),
  ('8b111111-0000-4000-8000-000000000003', 'da-other@test.local', '{"full_name":"DA Other"}'),
  ('8b111111-0000-4000-8000-000000000004', 'da-viewer@test.local', '{"full_name":"DA Viewer"}');
update public.profiles set role = 'admin' where id = '8b111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in
  ('8b111111-0000-4000-8000-000000000002', '8b111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('8b222222-0000-4000-8000-00000000000a', 'DA PM', '8b111111-0000-4000-8000-000000000002'),
  ('8b222222-0000-4000-8000-00000000000b', 'DA Other', '8b111111-0000-4000-8000-000000000003');
update public.app_settings set value = to_jsonb('2026-01-01'::text) where key = 'emails_tracked_from';

-- one case per rule; "ok" has everything and nothing due
insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, client_email, invoice_paid_on,
                          contractual_duration_days, duration_days, placeholder_invoice_number) values
  (pg_temp.c('01'), 'GS', 990910001, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('02'), 'GS', 990910002, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('03'), 'GS', 990910003, null,             'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('04'), 'GS', 990910004, 'after_delivery', 'works', 'in_progress', '  ',      1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('05'), 'GS', 990910005, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', null, 100, false),
  (pg_temp.c('06'), 'GS', 990910006, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 0, false),
  (pg_temp.c('07'), 'GS', 990910007, 'before_delivery','works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', null, 120, null, false),
  (pg_temp.c('08'), 'GS', 990910008, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('09'), 'GS', 990910009, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2025-06-01', 30, 30, false),
  (pg_temp.c('10'), 'GS', 990910010, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('11'), 'GS', 990910011, 'after_delivery', 'works', 'not_started', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('12'), 'GS', 990910012, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, ' ',            '2026-03-01', 120, 100, false),
  (pg_temp.c('13'), 'GS', 990910013, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', null, 120, 100, false),
  (pg_temp.c('14'), 'GS', 990910014, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, true),
  (pg_temp.c('15'), 'GS', 990910015, 'after_delivery', 'works', 'hold',        'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false),
  (pg_temp.c('16'), 'GS', 990910016, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140, 'a@test.local', '2026-03-01', 120, 100, false);
-- progress last recorded a week ago, except: 08 five weeks ago, 10 at 100%, 15 (on hold) long ago,
-- 11 not started
insert into public.poc_updates (case_id, week_start, poc, source, entered_at)
  select pg_temp.c(x), '2026-04-04', 0.5, 'migration', '2026-04-04'
  from unnest(array['01','02','03','04','05','06','07','09','12','13','14','16']) x;
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('08'), '2026-03-07', 0.5, 'migration', '2026-03-07'),
  (pg_temp.c('15'), '2026-01-03', 0.5, 'migration', '2026-01-03'),
  (pg_temp.c('10'), '2026-04-04', 1, 'migration', '2026-04-04');
-- the PM holds every case but 02 (nobody) and 16 (the other PM), since before emails were tracked
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select pg_temp.c(x), '8b222222-0000-4000-8000-00000000000a', 'current', '2025-12-01'
  from unnest(array['01','03','04','05','06','07','08','09','10','12','13','14','15']) x;
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  -- 11: given to its first PM after emails were tracked
  (pg_temp.c('11'), '8b222222-0000-4000-8000-00000000000a', 'current', '2026-04-01'),
  (pg_temp.c('16'), '8b222222-0000-4000-8000-00000000000b', 'current', '2025-12-01');
insert into public.case_requests (case_id, kind, reason, requested_by) values
  (pg_temp.c('16'), 'hold', 'Client away', '8b111111-0000-4000-8000-000000000003');
-- only these cases take part
update public.cases set record_class = 'historic' where id::text not like '8b333333-%';

set local role authenticated;
select pg_temp.act_as('8b111111-0000-4000-8000-000000000001');

select pg_temp.ok(pg_temp.boxes('01') = '', 'a case with everything in place is in no box');
select pg_temp.ok(pg_temp.boxes('02') = 'no_pm', 'nobody holds it: No PM');
select pg_temp.ok(pg_temp.boxes('03') = 'not_set_up', 'no stream: No stream or scope');
select pg_temp.ok(pg_temp.boxes('04') = 'not_set_up', 'a scope of spaces only: No stream or scope');
select pg_temp.ok(pg_temp.boxes('05') = 'no_contractual_duration', 'no contractual days');
select pg_temp.ok(pg_temp.boxes('06') = 'no_planned_duration', 'planned days of 0: No planned duration');
select pg_temp.ok(pg_temp.boxes('07') = '',
  'Before Delivery: no planned duration and no paid date are asked');
select pg_temp.ok(pg_temp.boxes('08') = 'stale_progress', 'in progress, last recorded 32 days ago: stale');
select pg_temp.ok(pg_temp.boxes('09') = 'delayed', 'past the contractual finish and not complete');
select pg_temp.ok(pg_temp.boxes('10') = 'at_100,handover_email_due',
  'at 100% and still open: its own box and the handover email');
select pg_temp.ok(pg_temp.boxes('11') = 'welcome_email_due',
  'not started, given to its first PM since emails are tracked: welcome email');
select pg_temp.ok(pg_temp.boxes('12') = 'no_client_email', 'a client email of spaces only');
select pg_temp.ok(pg_temp.boxes('13') = 'no_paid_date', 'After Delivery with no paid date');
select pg_temp.ok(pg_temp.boxes('14') = 'placeholder', 'a placeholder invoice number');
select pg_temp.ok(pg_temp.boxes('15') = '', 'on hold with old progress: not stale');
select pg_temp.ok(pg_temp.boxes('16') = 'request_waiting', 'a request waits for a decision');

-- the numbers: every open case, by box, and the cases with nothing due
select pg_temp.ok((select (d ->> 'open')::int = 16 and (d ->> 'clean')::int = 3
                     and d -> 'counts' = '{"no_pm":1,"not_set_up":2,"no_contractual_duration":1,
                       "no_planned_duration":1,"stale_progress":1,"delayed":1,"at_100":1,
                       "welcome_email_due":1,"handover_email_due":1,"request_waiting":1,
                       "no_client_email":1,"no_paid_date":1,"placeholder":1}'::jsonb
                     and d -> 'pm_names' = '["DA Other","DA PM"]'::jsonb
                   from public.due_actions(false, null) d),
  'the admin: 16 open cases, 3 with nothing due, each box counted, both PM names');

-- which box opens
select pg_temp.ok((select d ->> 'active' = 'no_pm' and jsonb_array_length(d -> 'rows') = 1
                   from public.due_actions(false, null) d),
  'no box asked for: the first one with cases opens, with its cases');
select pg_temp.ok((select d ->> 'active' = 'stale_progress'
                   from public.due_actions(false, array['at_100x', 'stale_progress', 'no_pm']) d),
  'the first box with cases is taken in the order the person sees them');
select pg_temp.ok((select d ->> 'active' = 'not_set_up' and jsonb_array_length(d -> 'rows') = 2
                   from public.due_actions(false, null, 'not_set_up') d),
  'the box asked for opens');
select pg_temp.ok((select d ->> 'active' = 'no_pm' from public.due_actions(false, null, 'nonsense') d),
  'an unknown box is not opened');
select pg_temp.ok((select d -> 'active' = 'null'::jsonb and jsonb_array_length(d -> 'rows') = 0
                     and (d ->> 'open')::int = 16
                   from public.due_actions(false, null, 'newsletter_due') d),
  'the newsletters'' box opens no list of cases; the numbers stay');

-- one PM chosen
select pg_temp.ok((select (d ->> 'open')::int = 1 and (d ->> 'clean')::int = 0
                     and (d -> 'counts' ->> 'request_waiting')::int = 1
                     and (select sum(n.value::int) from jsonb_each_text(d -> 'counts') n) = 1
                     and jsonb_array_length(d -> 'rows') = 1
                     and d -> 'pm_names' = '["DA Other","DA PM"]'::jsonb
                   from public.due_actions(false, null, 'request_waiting', 'DA Other') d),
  'one PM chosen: that PM''s cases only, the PM names all kept');
select pg_temp.ok((select d ->> 'active' = 'no_pm' and jsonb_array_length(d -> 'rows') = 0
                   from public.due_actions(false, null, null, 'DA Other') d),
  'one PM chosen, no box asked for: the box that opens does not depend on the PM');

-- several PMs ticked, or all but some (0087, plan 090)
select pg_temp.ok((select (d ->> 'open')::int = 2 and (d -> 'counts' ->> 'no_pm')::int = 1
                     and (d -> 'counts' ->> 'request_waiting')::int = 1
                   from public.due_actions(false, null, null, 'DA Other|none') d),
  'a PM and the cases with no PM ticked: those cases only');
select pg_temp.ok((select (d ->> 'open')::int = 15 and (d -> 'counts' ->> 'request_waiting')::int = 0
                     and (d -> 'counts' ->> 'no_pm')::int = 1
                   from public.due_actions(false, null, null, '!DA Other') d),
  'all but one PM: that PM''s cases left out, the cases with no PM kept');
select pg_temp.ok((select (d ->> 'open')::int = 14 and (d -> 'counts' ->> 'no_pm')::int = 0
                     and d -> 'pm_names' = '["DA Other","DA PM"]'::jsonb
                   from public.due_actions(false, null, null, '!DA Other|none') d),
  'all but one PM and the cases with no PM; the PM names all kept');
select pg_temp.ok(public.pick_allows(null, 'x') and public.pick_allows('', null)
                    and public.pick_allows('none', '') and not public.pick_allows('none', 'x')
                    and public.pick_allows('!a|b', 'c') and not public.pick_allows('!a|b', 'b')
                    and public.pick_allows('!a', null) and not public.pick_allows('!none', null),
  'pick_allows: no pick passes everything; none is the empty value');

-- a PM reads their own cases only
select pg_temp.act_as('8b111111-0000-4000-8000-000000000002');
select pg_temp.ok((select (d ->> 'open')::int = 14 and coalesce((d -> 'counts' ->> 'no_pm')::int, 0) = 0
                     and coalesce((d -> 'counts' ->> 'request_waiting')::int, 0) = 0
                     and d -> 'pm_names' = '["DA PM"]'::jsonb
                   from public.due_actions(false, null) d),
  'a PM: their own 14 cases, not the unassigned one, not the other PM''s');
select pg_temp.ok(pg_temp.boxes('16') = '' and pg_temp.boxes('08') = 'stale_progress',
  'a PM does not get another PM''s case in any list');

-- a viewer reads what the admin reads
select pg_temp.act_as('8b111111-0000-4000-8000-000000000004');
select pg_temp.ok((select (d ->> 'open')::int = 16 and (d ->> 'clean')::int = 3
                   from public.due_actions(false, null) d),
  'a viewer reads every open case');

-- the saved figures give the same answer as the live calculation
reset role;
select public.case_figures_refresh(array(select id from public.cases where id::text like '8b333333-%'));
set local role authenticated;
select pg_temp.act_as('8b111111-0000-4000-8000-000000000001');
select pg_temp.ok((select bool_and(public.due_actions(true, null, k) = public.due_actions(false, null, k))
                   from unnest(array['no_pm', 'stale_progress', 'delayed', 'at_100',
                                     'handover_email_due', 'newsletter_due']) k),
  'the saved figures and the live calculation give the same boxes and lists');

-- a cancelled case leaves the boxes
reset role;
update public.cases set status = 'cancelled' where id = pg_temp.c('09');
set local role authenticated;
select pg_temp.act_as('8b111111-0000-4000-8000-000000000001');
select pg_temp.ok((select (d ->> 'open')::int = 15 and coalesce((d -> 'counts' ->> 'delayed')::int, 0) = 0
                   from public.due_actions(false, null) d),
  'a cancelled case is no longer counted');

-- signed out: refused
reset role;
set local role anon;
do $$
begin
  begin
    perform public.due_actions(true, null);
    raise exception 'FAILED: a signed-out caller read the due actions';
  exception when insufficient_privilege then
    raise notice 'ok   a signed-out caller is refused';
  end;
end $$;

rollback;

-- 0056_case_figures
-- Saved case figures (plan 054, step 1). Every list reads case_overview, which
-- works each case's dates, target and schedule status out on every read; on
-- the free database one such read costs 1-1.5 s and a screen makes 5 to 12.
-- This keeps a copy of what case_overview adds to a case, so later steps can
-- read a plain table. Nothing reads it yet.
--
--   * case_overview is untouched and stays the one place the rules live.
--   * A change to anything a case's figures depend on MARKS the case (and the
--     other cases of its unit) as waiting. Marking is one small write, safe
--     inside the loops of the import and the sheet loads.
--   * A job every 10 minutes works the waiting cases out again. Target today
--     and delayed days move with the date, so a row worked out on an earlier
--     day waits too: after midnight the job goes through every case.
--     The job takes only rows nobody else holds, in small batches, each
--     saved on its own, so it never keeps a person's save waiting for long.
--   * A reader must use a saved row only when it is not waiting and was
--     worked out today; otherwise it asks case_overview. So a reader is never
--     wrong, only slower for the few waiting cases.

-- ---------------------------------------------------------------- the saved figures
create table public.case_figures (
  case_id uuid primary key references public.cases (id) on delete cascade,
  poc_current numeric(6,4),
  poc_previous numeric(6,4),
  poc_week_start date,
  poc_entered_at timestamp with time zone,
  agreement_value_egp numeric,
  agreement_count bigint,
  contractor text,
  contractor_serials text,
  pm_names text,
  pm_ids uuid[],
  backlog_egp numeric,
  schedule_duration_days integer,
  planned_start date,
  planned_finish date,
  contract_finish date,
  max_planned date,
  max_contractual date,
  target_today numeric,
  pm_target_today numeric,
  delayed_days numeric,
  contractual_index text,
  project_index text,
  open_agreement_days integer,
  project_weight integer,
  updates_by text,
  bd_group text,
  bd_window_start date,
  bd_window_end date,
  bd_target_today numeric,
  bd_status text,
  schedule_status text,
  -- waiting to be worked out again: do not use this row
  stale boolean not null default true,
  -- the day (schedule_today) the figures were worked out for
  worked_day date,
  worked_out_at timestamptz
);
create index case_figures_stale_idx on public.case_figures (case_id) where stale;

alter table public.case_figures enable row level security;
-- the same people who read the case read its figures (cases_select)
create policy case_figures_select on public.case_figures for select to authenticated
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));
-- no write policy: only the functions below write, as the owner

-- ---------------------------------------------------------------- when the job last ran
create table public.case_figures_state (
  id boolean primary key default true check (id),
  -- the last day every case was worked out, and when that finished
  full_day date,
  full_at timestamptz,
  ran_at timestamptz,
  checked_at timestamptz,
  -- the admin asked for everything again: rows worked out before this wait
  redo_at timestamptz
);
alter table public.case_figures_state enable row level security;
create policy case_figures_state_admin on public.case_figures_state for select to authenticated
  using (public.is_admin());
insert into public.case_figures_state (id) values (true);

-- each check of the saved figures against the live calculation
create table public.case_figures_checks (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default now(),
  -- cases whose saved figures differ from case_overview (must be 0)
  drift integer not null,
  -- how many cases were looked at (a sample picked at random)
  looked_at integer not null,
  -- cases waiting to be worked out at that moment
  waiting integer not null
);
alter table public.case_figures_checks enable row level security;
create policy case_figures_checks_admin on public.case_figures_checks for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------- mark cases as waiting
-- The cases given, the cases of the units given, the other cases of their
-- units (a unit's total and a sequence of works reach across a unit) and the
-- cases that follow them in a sequence.
create function public.case_figures_mark(p_ids uuid[], p_units text[])
returns void
language sql security definer set search_path = public as $$
  with hit as (
    select c.id, c.unit_code from cases c where c.id = any (coalesce(p_ids, '{}'))
  ),
  unit_codes as (
    select unit_code from hit where unit_code is not null
    union
    select u from unnest(coalesce(p_units, '{}')) u where u is not null
  ),
  ids as (
    select id from hit
    union
    select c.id from cases c where c.unit_code in (select unit_code from unit_codes)
    union
    select l.case_id from case_links l where l.predecessor_id in (select id from hit)
  )
  insert into case_figures (case_id, stale)
  select i.id, true from ids i order by i.id
  on conflict (case_id) do update set stale = true where not case_figures.stale
$$;
revoke execute on function public.case_figures_mark(uuid[], text[]) from public, anon, authenticated;

-- every case (a holiday changes working days everywhere)
create function public.case_figures_mark_all()
returns void
language sql security definer set search_path = public as $$
  insert into case_figures (case_id, stale)
  select c.id, true from cases c order by c.id
  on conflict (case_id) do update set stale = true where not case_figures.stale
$$;
revoke execute on function public.case_figures_mark_all() from public, anon, authenticated;

-- ---------------------------------------------------------------- the triggers that mark
create function public.case_figures_on_cases() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform case_figures_mark((select array_agg(id) from new_rows), null);
  elsif tg_op = 'UPDATE' then
    perform case_figures_mark(
      (select array_agg(id) from new_rows),
      -- a case moved to another unit: the unit it left changes too
      (select array_agg(distinct o.unit_code) from old_rows o join new_rows n on n.id = o.id
       where o.unit_code is distinct from n.unit_code));
  else
    perform case_figures_mark(null, (select array_agg(distinct unit_code) from old_rows));
  end if;
  return null;
end
$$;
create trigger case_figures_cases_ins after insert on public.cases
  referencing new table as new_rows for each statement execute function public.case_figures_on_cases();
create trigger case_figures_cases_upd after update on public.cases
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_cases();
create trigger case_figures_cases_del after delete on public.cases
  referencing old table as old_rows for each statement execute function public.case_figures_on_cases();

-- progress, PM assignments: the row names its case
create function public.case_figures_on_case_rows() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct case_id) into v_ids from new_rows;
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct case_id) into v_ids
    from (select case_id from new_rows union select case_id from old_rows) r;
  else
    select array_agg(distinct case_id) into v_ids from old_rows;
  end if;
  perform case_figures_mark(v_ids, null);
  return null;
end
$$;
create trigger case_figures_poc_ins after insert on public.poc_updates
  referencing new table as new_rows for each statement execute function public.case_figures_on_case_rows();
create trigger case_figures_poc_upd after update on public.poc_updates
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_case_rows();
create trigger case_figures_poc_del after delete on public.poc_updates
  referencing old table as old_rows for each statement execute function public.case_figures_on_case_rows();
create trigger case_figures_assign_ins after insert on public.assignments
  referencing new table as new_rows for each statement execute function public.case_figures_on_case_rows();
create trigger case_figures_assign_upd after update on public.assignments
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_case_rows();
create trigger case_figures_assign_del after delete on public.assignments
  referencing old table as old_rows for each statement execute function public.case_figures_on_case_rows();

-- agreements reach a case by its id or by its quotation
create function public.case_figures_on_agreements() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct c.id) into v_ids from new_rows a join cases c
      on c.id = a.case_id or (c.finance_system = a.finance_system and c.quotation_id = a.quotation_id);
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct c.id) into v_ids
    from (select case_id, finance_system, quotation_id from new_rows
          union select case_id, finance_system, quotation_id from old_rows) a
    join cases c
      on c.id = a.case_id or (c.finance_system = a.finance_system and c.quotation_id = a.quotation_id);
  else
    select array_agg(distinct c.id) into v_ids from old_rows a join cases c
      on c.id = a.case_id or (c.finance_system = a.finance_system and c.quotation_id = a.quotation_id);
  end if;
  perform case_figures_mark(v_ids, null);
  return null;
end
$$;
create trigger case_figures_agr_ins after insert on public.agreements
  referencing new table as new_rows for each statement execute function public.case_figures_on_agreements();
create trigger case_figures_agr_upd after update on public.agreements
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_agreements();
create trigger case_figures_agr_del after delete on public.agreements
  referencing old table as old_rows for each statement execute function public.case_figures_on_agreements();

-- a sequence of works: both ends
create function public.case_figures_on_links() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct x) into v_ids
    from (select case_id as x from new_rows union select predecessor_id from new_rows) r;
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct x) into v_ids
    from (select case_id as x from new_rows union select predecessor_id from new_rows
          union select case_id from old_rows union select predecessor_id from old_rows) r;
  else
    select array_agg(distinct x) into v_ids
    from (select case_id as x from old_rows union select predecessor_id from old_rows) r;
  end if;
  perform case_figures_mark(v_ids, null);
  return null;
end
$$;
create trigger case_figures_links_ins after insert on public.case_links
  referencing new table as new_rows for each statement execute function public.case_figures_on_links();
create trigger case_figures_links_upd after update on public.case_links
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_links();
create trigger case_figures_links_del after delete on public.case_links
  referencing old table as old_rows for each statement execute function public.case_figures_on_links();

-- a unit's dates
create function public.case_figures_on_units() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_units text[];
begin
  if tg_op = 'INSERT' then
    select array_agg(distinct unit_code) into v_units from new_rows;
  elsif tg_op = 'UPDATE' then
    select array_agg(distinct unit_code) into v_units
    from (select unit_code from new_rows union select unit_code from old_rows) r;
  else
    select array_agg(distinct unit_code) into v_units from old_rows;
  end if;
  perform case_figures_mark(null, v_units);
  return null;
end
$$;
create trigger case_figures_units_ins after insert on public.units
  referencing new table as new_rows for each statement execute function public.case_figures_on_units();
create trigger case_figures_units_upd after update on public.units
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_units();
create trigger case_figures_units_del after delete on public.units
  referencing old table as old_rows for each statement execute function public.case_figures_on_units();

-- a PM renamed: the cases that show the name
create function public.case_figures_on_pm_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform case_figures_mark(
    (select array_agg(distinct a.case_id) from assignments a
     join new_rows n on n.id = a.pm_id join old_rows o on o.id = n.id
     where n.name is distinct from o.name),
    null);
  return null;
end
$$;
create trigger case_figures_pm_upd after update on public.project_managers
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.case_figures_on_pm_name();

-- a holiday moves working days for every case
create function public.case_figures_on_holidays() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform case_figures_mark_all();
  return null;
end
$$;
create trigger case_figures_holidays after insert or update or delete on public.holidays
  for each statement execute function public.case_figures_on_holidays();

-- ---------------------------------------------------------------- work figures out
-- Copies the figures of the given cases (NULL = every case) from
-- case_overview. The caller holds the rows' locks (case_figures_batch), so a
-- change saved while this runs marks the case again after it.
create function public.case_figures_refresh(p_ids uuid[])
returns integer
language plpgsql security definer
set search_path = public
-- the same plan from the first call to the last (as case_overview_many, 0050)
set plan_cache_mode = force_generic_plan
as $$
declare
  v_today date := schedule_today();
  v_n integer;
begin
  -- Two statements on purpose: "p_ids is null or id = any (p_ids)" in one
  -- would make the database work every case out to refresh a single one.
  if p_ids is null then
    insert into case_figures (case_id, poc_current, poc_previous, poc_week_start, poc_entered_at, agreement_value_egp, agreement_count,
    contractor, contractor_serials, pm_names, pm_ids, backlog_egp, schedule_duration_days,
    planned_start, planned_finish, contract_finish, max_planned, max_contractual, target_today,
    pm_target_today, delayed_days, contractual_index, project_index, open_agreement_days,
    project_weight, updates_by, bd_group, bd_window_start, bd_window_end, bd_target_today,
    bd_status, schedule_status,
    stale, worked_day, worked_out_at)
    select o.id, o.poc_current, o.poc_previous, o.poc_week_start, o.poc_entered_at, o.agreement_value_egp,
    o.agreement_count, o.contractor, o.contractor_serials, o.pm_names, o.pm_ids, o.backlog_egp,
    o.schedule_duration_days, o.planned_start, o.planned_finish, o.contract_finish, o.max_planned,
    o.max_contractual, o.target_today, o.pm_target_today, o.delayed_days, o.contractual_index,
    o.project_index, o.open_agreement_days, o.project_weight, o.updates_by, o.bd_group,
    o.bd_window_start, o.bd_window_end, o.bd_target_today, o.bd_status, o.schedule_status,
    false, v_today, clock_timestamp()
    from case_overview o
    order by o.id
    on conflict (case_id) do update set
      poc_current = excluded.poc_current,
      poc_previous = excluded.poc_previous,
      poc_week_start = excluded.poc_week_start,
      poc_entered_at = excluded.poc_entered_at,
      agreement_value_egp = excluded.agreement_value_egp,
      agreement_count = excluded.agreement_count,
      contractor = excluded.contractor,
      contractor_serials = excluded.contractor_serials,
      pm_names = excluded.pm_names,
      pm_ids = excluded.pm_ids,
      backlog_egp = excluded.backlog_egp,
      schedule_duration_days = excluded.schedule_duration_days,
      planned_start = excluded.planned_start,
      planned_finish = excluded.planned_finish,
      contract_finish = excluded.contract_finish,
      max_planned = excluded.max_planned,
      max_contractual = excluded.max_contractual,
      target_today = excluded.target_today,
      pm_target_today = excluded.pm_target_today,
      delayed_days = excluded.delayed_days,
      contractual_index = excluded.contractual_index,
      project_index = excluded.project_index,
      open_agreement_days = excluded.open_agreement_days,
      project_weight = excluded.project_weight,
      updates_by = excluded.updates_by,
      bd_group = excluded.bd_group,
      bd_window_start = excluded.bd_window_start,
      bd_window_end = excluded.bd_window_end,
      bd_target_today = excluded.bd_target_today,
      bd_status = excluded.bd_status,
      schedule_status = excluded.schedule_status,
      stale = false, worked_day = excluded.worked_day, worked_out_at = excluded.worked_out_at;
  else
    insert into case_figures (case_id, poc_current, poc_previous, poc_week_start, poc_entered_at, agreement_value_egp, agreement_count,
    contractor, contractor_serials, pm_names, pm_ids, backlog_egp, schedule_duration_days,
    planned_start, planned_finish, contract_finish, max_planned, max_contractual, target_today,
    pm_target_today, delayed_days, contractual_index, project_index, open_agreement_days,
    project_weight, updates_by, bd_group, bd_window_start, bd_window_end, bd_target_today,
    bd_status, schedule_status,
    stale, worked_day, worked_out_at)
    select o.id, o.poc_current, o.poc_previous, o.poc_week_start, o.poc_entered_at, o.agreement_value_egp,
    o.agreement_count, o.contractor, o.contractor_serials, o.pm_names, o.pm_ids, o.backlog_egp,
    o.schedule_duration_days, o.planned_start, o.planned_finish, o.contract_finish, o.max_planned,
    o.max_contractual, o.target_today, o.pm_target_today, o.delayed_days, o.contractual_index,
    o.project_index, o.open_agreement_days, o.project_weight, o.updates_by, o.bd_group,
    o.bd_window_start, o.bd_window_end, o.bd_target_today, o.bd_status, o.schedule_status,
    false, v_today, clock_timestamp()
    from (select * from case_overview where id = any (p_ids) offset 0) o
    order by o.id
    on conflict (case_id) do update set
      poc_current = excluded.poc_current,
      poc_previous = excluded.poc_previous,
      poc_week_start = excluded.poc_week_start,
      poc_entered_at = excluded.poc_entered_at,
      agreement_value_egp = excluded.agreement_value_egp,
      agreement_count = excluded.agreement_count,
      contractor = excluded.contractor,
      contractor_serials = excluded.contractor_serials,
      pm_names = excluded.pm_names,
      pm_ids = excluded.pm_ids,
      backlog_egp = excluded.backlog_egp,
      schedule_duration_days = excluded.schedule_duration_days,
      planned_start = excluded.planned_start,
      planned_finish = excluded.planned_finish,
      contract_finish = excluded.contract_finish,
      max_planned = excluded.max_planned,
      max_contractual = excluded.max_contractual,
      target_today = excluded.target_today,
      pm_target_today = excluded.pm_target_today,
      delayed_days = excluded.delayed_days,
      contractual_index = excluded.contractual_index,
      project_index = excluded.project_index,
      open_agreement_days = excluded.open_agreement_days,
      project_weight = excluded.project_weight,
      updates_by = excluded.updates_by,
      bd_group = excluded.bd_group,
      bd_window_start = excluded.bd_window_start,
      bd_window_end = excluded.bd_window_end,
      bd_target_today = excluded.bd_target_today,
      bd_status = excluded.bd_status,
      schedule_status = excluded.schedule_status,
      stale = false, worked_day = excluded.worked_day, worked_out_at = excluded.worked_out_at;
  end if;
  get diagnostics v_n = row_count;
  return v_n;
end
$$;
revoke execute on function public.case_figures_refresh(uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------- the check
-- Cases whose saved figures (not waiting, worked out today) differ from the
-- live calculation. Must be 0. p_sample: look at that many cases picked at
-- random (the job's hourly look: the whole register would keep the free
-- database busy for half a minute); NULL = every case.
create function public.case_figures_drift(p_sample integer)
returns integer
language plpgsql stable security definer
set search_path = public
set plan_cache_mode = force_generic_plan
as $$
declare
  v_today date := schedule_today();
  v_ids uuid[];
  v_n integer;
begin
  if p_sample is not null then
    select array(select f.case_id from case_figures f
                 where not f.stale and f.worked_day = v_today
                 order by random() limit p_sample) into v_ids;
  end if;
  -- The live side is worked out first and on its own ("materialized"), for
  -- the sampled ids only: joined freely, the database once chose to work the
  -- whole register out per row and ran out of memory.
  if v_ids is null then
    with live as materialized (select * from case_overview)
    select count(*) into v_n
    from live o join case_figures f on f.case_id = o.id
    where not f.stale and f.worked_day = v_today
      and (f.poc_current, f.poc_previous, f.poc_week_start, f.poc_entered_at, f.agreement_value_egp,
         f.agreement_count, f.contractor, f.contractor_serials, f.pm_names, f.pm_ids, f.backlog_egp,
         f.schedule_duration_days, f.planned_start, f.planned_finish, f.contract_finish, f.max_planned,
         f.max_contractual, f.target_today, f.pm_target_today, f.delayed_days, f.contractual_index,
         f.project_index, f.open_agreement_days, f.project_weight, f.updates_by, f.bd_group,
         f.bd_window_start, f.bd_window_end, f.bd_target_today, f.bd_status, f.schedule_status)
          is distinct from
          (o.poc_current, o.poc_previous, o.poc_week_start, o.poc_entered_at, o.agreement_value_egp,
         o.agreement_count, o.contractor, o.contractor_serials, o.pm_names, o.pm_ids, o.backlog_egp,
         o.schedule_duration_days, o.planned_start, o.planned_finish, o.contract_finish, o.max_planned,
         o.max_contractual, o.target_today, o.pm_target_today, o.delayed_days, o.contractual_index,
         o.project_index, o.open_agreement_days, o.project_weight, o.updates_by, o.bd_group,
         o.bd_window_start, o.bd_window_end, o.bd_target_today, o.bd_status, o.schedule_status);
  else
    with live as materialized (select * from case_overview where id = any (v_ids))
    select count(*) into v_n
    from live o join case_figures f on f.case_id = o.id
    where not f.stale and f.worked_day = v_today
      and (f.poc_current, f.poc_previous, f.poc_week_start, f.poc_entered_at, f.agreement_value_egp,
         f.agreement_count, f.contractor, f.contractor_serials, f.pm_names, f.pm_ids, f.backlog_egp,
         f.schedule_duration_days, f.planned_start, f.planned_finish, f.contract_finish, f.max_planned,
         f.max_contractual, f.target_today, f.pm_target_today, f.delayed_days, f.contractual_index,
         f.project_index, f.open_agreement_days, f.project_weight, f.updates_by, f.bd_group,
         f.bd_window_start, f.bd_window_end, f.bd_target_today, f.bd_status, f.schedule_status)
          is distinct from
          (o.poc_current, o.poc_previous, o.poc_week_start, o.poc_entered_at, o.agreement_value_egp,
         o.agreement_count, o.contractor, o.contractor_serials, o.pm_names, o.pm_ids, o.backlog_egp,
         o.schedule_duration_days, o.planned_start, o.planned_finish, o.contract_finish, o.max_planned,
         o.max_contractual, o.target_today, o.pm_target_today, o.delayed_days, o.contractual_index,
         o.project_index, o.open_agreement_days, o.project_weight, o.updates_by, o.bd_group,
         o.bd_window_start, o.bd_window_end, o.bd_target_today, o.bd_status, o.schedule_status);
  end if;
  return v_n;
end
$$;
revoke execute on function public.case_figures_drift(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------- the job
-- One batch: up to p_limit cases that wait (marked, worked out on an earlier
-- day, or before the admin asked for everything again) and that nobody else
-- holds. Returns how many it worked out.
create function public.case_figures_batch(p_limit integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_today date := schedule_today();
  v_redo timestamptz;
  v_ids uuid[];
begin
  select redo_at into v_redo from case_figures_state;
  -- a case with no row yet (the insert trigger makes one; this is the net)
  insert into case_figures (case_id, stale)
  select c.id, true from cases c
  where not exists (select 1 from case_figures f where f.case_id = c.id)
  order by c.id
  on conflict (case_id) do nothing;

  select array_agg(case_id) into v_ids
  from (select case_id from case_figures
        where stale or worked_day is distinct from v_today
           or (v_redo is not null and (worked_out_at is null or worked_out_at < v_redo))
        order by case_id limit greatest(coalesce(p_limit, 500), 1)
        for update skip locked) s;
  if v_ids is null then return 0; end if;
  return case_figures_refresh(v_ids);
end
$$;
revoke execute on function public.case_figures_batch(integer) from public, anon, authenticated;

-- After the batches: note a finished day, and once an hour look at 300 cases
-- picked at random against the live calculation.
create function public.case_figures_after_run()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_today date := schedule_today();
  v_state case_figures_state;
begin
  select * into v_state from case_figures_state;
  if not exists (select 1 from case_figures
                 where worked_day is distinct from v_today
                    or (v_state.redo_at is not null
                        and (worked_out_at is null or worked_out_at < v_state.redo_at))) then
    update case_figures_state set full_day = v_today, full_at = now(), redo_at = null
    where full_day is distinct from v_today or redo_at is not null;
  end if;
  if v_state.checked_at is null or v_state.checked_at < now() - interval '55 minutes' then
    insert into case_figures_checks (drift, looked_at, waiting)
    values (case_figures_drift(300),
            least(300, (select count(*) from case_figures where not stale and worked_day = v_today)),
            (select count(*) from case_figures where stale or worked_day is distinct from v_today));
    update case_figures_state set checked_at = now() where id;
  end if;
  update case_figures_state set ran_at = now() where id;
end
$$;
revoke execute on function public.case_figures_after_run() from public, anon, authenticated;

-- What the scheduler calls every 10 minutes: batches of 250, each saved on
-- its own (so its hold on the rows lasts a batch, not the whole run).
-- (No "security definer" and no "set": a procedure with either may not save
-- part-way. The scheduler runs it as the owner.)
create procedure public.case_figures_run()
language plpgsql as $$
declare
  v_n integer;
  v_round integer := 0;
begin
  loop
    v_n := public.case_figures_batch(250);
    commit;
    v_round := v_round + 1;
    exit when v_n = 0 or v_round >= 60;
  end loop;
  perform public.case_figures_after_run();
end
$$;
revoke execute on procedure public.case_figures_run() from public, anon, authenticated;

-- ---------------------------------------------------------------- the admin asks for everything again
-- The next run of the job works every case out again (within 10 minutes).
create function public.case_figures_work_out_again()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  update case_figures_state set redo_at = clock_timestamp() where id;
end
$$;
revoke execute on function public.case_figures_work_out_again() from public, anon;
grant execute on function public.case_figures_work_out_again() to authenticated;

-- ---------------------------------------------------------------- schedule the job
-- The table is NOT filled here: this migration holds a lock on `cases` (the
-- new triggers) until it ends, and working every case out inside it would
-- keep people's saves waiting. The job's first runs fill it, batch by batch.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('case-figures', '*/10 * * * *', $job$call public.case_figures_run()$job$);

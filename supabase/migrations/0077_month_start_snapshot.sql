-- 0077_month_start_snapshot
-- Plan 068 step 1 (DECISIONS 0082): the progress every case starts a month
-- with is kept, and a project manager may lower a figure down to it.
--
-- The owner, 2026-12-20: "take a snap shot for the first of the month and
-- allow pms to change the poc down but not down to what before the start of
-- the month". Until now the start was worked out each time from the figures
-- dated before the 1st (a sheet loaded later with an earlier date moved it),
-- and a PM could not lower a figure at all.

-- ---------------------------------------------------------------- 1. the snapshot
create table public.month_poc_start (
  month date not null check (month = date_trunc('month', month)::date),
  case_id uuid not null references public.cases (id) on delete cascade,
  poc numeric not null check (poc >= 0 and poc <= 1),
  taken_at timestamptz not null default now(),
  primary key (month, case_id)
);
alter table public.month_poc_start enable row level security;
create index month_poc_start_case_idx on public.month_poc_start (case_id, month);
-- Read like the progress figures themselves. Written only by the function below.
create policy month_poc_start_select on public.month_poc_start
  for select using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

-- Takes the month's snapshot: every works case in the register (historic left
-- out) with the last figure dated before the 1st. A case already in it is
-- never touched again.
create function public.month_start_take(p_month date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_n integer;
begin
  insert into month_poc_start (month, case_id, poc)
  select p_month, c.id, least(1, greatest(0, coalesce(public.poc_before(c.id, p_month), 0)))
  from cases c
  where c.category = 'works' and c.record_class <> 'historic'
  on conflict (month, case_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.month_start_take(date) from public, anon, authenticated;

-- What a case started a month with: the snapshot, or for a case that came
-- into the register after it was taken, the last figure dated before the 1st.
create function public.month_start_poc(p_case_id uuid, p_month date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.poc from month_poc_start s where s.month = p_month and s.case_id = p_case_id),
    public.poc_before(p_case_id, p_month),
    0)
$$;
revoke execute on function public.month_start_poc(uuid, date) from public, anon, authenticated;

-- The month that is running now: a case with a target keeps the figure its
-- target was worked out from, so nothing on Targets moves with this migration.
insert into public.month_poc_start (month, case_id, poc)
select m.month, c.id,
       least(1, greatest(0, coalesce(
         (select t.current_poc from public.case_targets t
          join public.target_months tm on tm.month = t.month and tm.generation = t.generation
          where t.month = m.month and t.case_id = c.id limit 1),
         public.poc_before(c.id, m.month), 0)))
from public.cases c
cross join (select date_trunc('month', public.schedule_today())::date as month) m
where c.category = 'works' and c.record_class <> 'historic'
on conflict (month, case_id) do nothing;

-- The job that already runs every 10 minutes (0056) takes a new month's
-- snapshot on its first run of the month: no second job.
create or replace procedure public.case_figures_run()
language plpgsql as $$
declare
  v_n integer;
  v_round integer := 0;
  v_month date := date_trunc('month', public.schedule_today())::date;
begin
  if not exists (select 1 from public.month_poc_start where month = v_month) then
    perform public.month_start_take(v_month);
    commit;
  end if;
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

-- ---------------------------------------------------------------- 2. lowering a figure
-- 0051's function with one rule changed: a PM may lower a figure, with a
-- reason, down to what the case started the month with (it was: never). The
-- admin lowers to anything, with a reason, as before.
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
  v_today date := public.schedule_today();
  v_floor numeric;
begin
  if not (v_admin or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'fees' then
    raise exception 'Fees have no progress to record.' using errcode = '23514';
  end if;
  if v_case.record_class = 'historic' or v_case.status in ('cancelled', 'void') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_poc is null or p_poc < 0 or p_poc > 1 then
    raise exception 'Progress must be between 0 and 100%%.' using errcode = '23514';
  end if;

  select poc into v_last from poc_updates where case_id = p_case_id order by entered_at desc limit 1;
  if v_last is not null and p_poc < v_last then
    if not v_admin then
      -- a PM corrects a figure of this month, never one the month started with
      v_floor := public.month_start_poc(p_case_id, date_trunc('month', v_today)::date);
      if p_poc < v_floor then
        raise exception 'Progress cannot go below %, the figure this case started the month with. Ask an admin to correct it.',
          rtrim(rtrim(to_char(round(v_floor * 100, 2), 'FM990.00'), '0'), '.') || '%'
          using errcode = '42501', detail = 'below_month_start';
      end if;
    end if;
    if p_reason is null or char_length(btrim(p_reason)) < 3 then
      raise exception 'A reason is required to lower the progress.' using errcode = '23514';
    end if;
  end if;

  insert into poc_updates (case_id, week_start, poc, reason, entered_by)
  values (p_case_id, public.week_start_of(v_today), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc >= 1 and v_case.status in ('not_started', 'in_progress') then
    -- finished: Completed today; the handover email stays due
    update cases
       set status = 'completed',
           actual_start = coalesce(actual_start, v_today),
           actual_finish = coalesce(actual_finish, v_today),
           completed_by_progress_on = v_today
     where id = p_case_id;
    perform public.write_change('cases', p_case_id, 'status', v_case.status::text, 'completed',
                                'Progress reached 100%');
  elsif p_poc > 0 and p_poc < 1 and v_case.status = 'not_started' then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, v_today) where id = p_case_id;
  elsif p_poc < 1 and v_case.status = 'completed' then
    update cases set status = public.status_for_progress(p_poc), actual_finish = null, dlp_end = null,
                     completed_by_progress_on = null
     where id = p_case_id;
    -- its handover will be due again when the case is back at 100%
    update client_emails
       set undone_at = now(), undone_by = auth.uid(),
           undo_note = 'Progress lowered after the handover: ' || coalesce(btrim(p_reason), '')
     where kind = 'handover' and undone_at is null and p_case_id = any (case_ids);
  elsif p_poc = 0 and v_case.status = 'in_progress' then
    update cases set status = 'not_started' where id = p_case_id;
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;

-- ---------------------------------------------------------------- 3. everything starts from the snapshot
-- The gain of the month per case (0031), the snapshot before the worked-out figure.
create or replace view public.case_month_progress
with (security_invoker = true) as
with m as (
  select date_trunc('month', public.schedule_today())::date as month
)
select c.id as case_id,
       m.month,
       coalesce(t.current_poc, ms.poc, s.poc, 0) as poc_start,
       coalesce(l.poc_current, 0) as poc_now,
       greatest(0, coalesce(l.poc_current, 0) - coalesce(t.current_poc, ms.poc, s.poc, 0)) as achieved_pct,
       greatest(0, coalesce(l.poc_current, 0) - coalesce(t.current_poc, ms.poc, s.poc, 0))
         * coalesce(c.amount_before_vat_egp, 0) as achieved_egp,
       t.final_pct as target_pct,
       t.final_pct * t.amount_before_vat_egp as target_egp
from public.cases c
cross join m
left join public.case_latest_poc l on l.case_id = c.id
left join public.month_poc_start ms on ms.case_id = c.id and ms.month = m.month
left join lateral (
  select p.poc from public.poc_updates p
  where p.case_id = c.id
    and (case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end) < m.month
  order by p.entered_at desc
  limit 1
) s on true
left join lateral (
  select ct.current_poc, ct.final_pct, ct.amount_before_vat_egp
  from public.case_targets ct
  join public.target_months tm on tm.month = ct.month and tm.generation = ct.generation and tm.status = 'issued'
  where ct.case_id = c.id and ct.month = m.month
  limit 1
) t on true;

-- Targets are worked out from the snapshot: 0053's function, one line changed
-- (`o.poc`).
create or replace function public.target_recalc(p_month date, p_case_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_month_end date := (p_month + interval '1 month' - interval '1 day')::date;
  v_stream public.ew_stream;
  v_deficit numeric;
  v_room numeric;
  v_round integer;
  v_n integer;
  v_gen integer;
  v_req numeric;
  v_dates numeric;
  v_factor numeric;
begin
  if p_case_ids is null then
    insert into target_months (month, generation, generated_at, generated_by) values (p_month, 1, now(), auth.uid())
    on conflict (month) do update
      set generation = target_months.generation + 1, generated_at = now(), generated_by = auth.uid()
    returning generation into v_gen;
  else
    select generation into v_gen from target_months where month = p_month;
    if v_gen is null or v_gen = 0 then
      raise exception 'Generate the targets first.' using errcode = '23514';
    end if;
    -- start those cases from nothing: one no longer in the running keeps a
    -- zero line, the others are filled in again just below
    update case_targets set deadline_pct = 0, raised_pct = 0, override_pct = null, override_note = null, override_by = null
    where month = p_month and generation = v_gen and case_id = any (p_case_ids);
  end if;

  insert into case_targets (month, generation, case_id, stream, amount_before_vat_egp, current_poc, deadline_date, deadline_pct)
  select p_month, v_gen, o.id, o.stream, o.amount_before_vat_egp, o.poc, o.deadline,
         greatest(0, least(1 - o.poc,
           case
             -- the admin holds this case's target
             when o.held then 0
             -- nobody holds it: nobody to give a target to
             when not o.has_pm then 0
             when o.stream = 'after_delivery' then
               case
                 when o.max_planned is null or coalesce(o.actual_start, o.planned_start) is null then 0
                 when v_month_end >= o.max_planned or o.max_planned <= coalesce(o.actual_start, o.planned_start) then 1
                 else greatest(0, least(1, (v_month_end - coalesce(o.actual_start, o.planned_start))::numeric
                                           / (o.max_planned - coalesce(o.actual_start, o.planned_start))))
               end - o.poc
             when o.deadline is null then 0
             -- the RE team: nothing until a first progress is in, whatever the scope
             when o.re_team and o.poc = 0 then 0
             -- the unit's own built area gets nothing until a first progress is in, late or not
             when o.grp = 'building' and o.poc = 0 then 0
             -- past its end: the whole remainder
             when o.months_left < 1 then 1 - o.poc
             -- the RE team: what is left in equal monthly parts up to the delivery
             when o.re_team then (1 - o.poc) / o.months_left
             -- the unit's own built area: what is left in equal monthly parts up to the end
             when o.grp = 'building' then (1 - o.poc) / o.months_left
             -- pools, landscape, SOG and the rest: in the six months before
             -- delivery, started or not; earlier only once started
             when o.months_left <= 6 or o.poc > 0 then (1 - o.poc) / o.months_left
             else 0
           end))
  from (
    select x.*,
           (extract(year from x.deadline) - extract(year from p_month)) * 12
             + extract(month from x.deadline) - extract(month from p_month) + 1 as months_left
    from (
      select c.id, c.stream, c.amount_before_vat_egp, c.actual_start, c.planned_start, c.max_planned,
             c.status, coalesce(c.poc_current, 0) as poc_now,
             public.month_start_poc(c.id, p_month) as poc,
             public.bd_target_group(coalesce(c.scope_of_work, c.service)) as grp,
             h.case_id is not null as held,
             cp.case_id is not null as has_pm,
             (c.stream = 'before_delivery' and rt.case_id is not null) as re_team,
             case
               when c.stream = 'after_delivery' then c.max_planned
               when rt.case_id is not null then coalesce(u.delivery_date, c.max_planned)
               -- the building group ends at its own planned finish; the rest at the delivery
               when public.bd_target_group(coalesce(c.scope_of_work, c.service)) = 'building'
                 then coalesce(c.max_planned, u.delivery_date)
               else coalesce(u.delivery_date, c.max_planned)
             end as deadline
      from case_overview c
      left join units u on u.unit_code = c.unit_code
      left join case_target_holds h on h.case_id = c.id and h.active
      left join case_current_pms cp on cp.case_id = c.id
      left join lateral (
        select a.case_id from assignments a join project_managers pm on pm.id = a.pm_id
        where a.case_id = c.id and a.to_date is null and a.assignment_type in ('current', 'shared')
          and lower(btrim(coalesce(pm.team, ''))) = 're'
        limit 1
      ) rt on true
      where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
        and coalesce(c.amount_before_vat_egp, 0) > 0
        -- External furniture is out of Targets (0053)
        and not public.target_excluded(coalesce(c.scope_of_work, c.service))
        and (p_case_ids is null or c.id = any (p_case_ids))
    ) x
    where x.poc < 1
      -- open now, or finished during this very month (it was open when the month started)
      and (x.status in ('unassigned', 'not_started', 'in_progress')
           or (x.status = 'completed' and x.poc_now > x.poc))
  ) o
  on conflict (month, generation, case_id) do update
    set stream = excluded.stream, amount_before_vat_egp = excluded.amount_before_vat_egp,
        current_poc = excluded.current_poc, deadline_date = excluded.deadline_date,
        deadline_pct = excluded.deadline_pct;
  get diagnostics v_n = row_count;

  -- The requirement is what the stream's targets add up to. Dates below it:
  -- raise the cases that can take more. Dates above it: bring every case down
  -- in the same proportion (a negative raised_pct), so the total is the requirement.
  foreach v_stream in array array['after_delivery', 'before_delivery']::public.ew_stream[] loop
    select q.amount_egp into v_req from target_requirements q where q.month = p_month and q.stream = v_stream;
    continue when v_req is null or v_req <= 0;
    if p_case_ids is null then
      select coalesce(sum(t.deadline_pct * t.amount_before_vat_egp), 0) into v_dates
      from case_targets t where t.month = p_month and t.generation = v_gen and t.stream = v_stream;
      v_factor := case when v_dates > v_req then v_req / v_dates end;
    else
      -- a few cases worked out again: the same proportion the rest of the stream was brought down by
      select case when sum(t.deadline_pct * t.amount_before_vat_egp) > 0 and sum(t.raised_pct * t.amount_before_vat_egp) < 0
                  then sum((t.deadline_pct + t.raised_pct) * t.amount_before_vat_egp) / sum(t.deadline_pct * t.amount_before_vat_egp) end
        into v_factor
      from case_targets t
      where t.month = p_month and t.generation = v_gen and t.stream = v_stream and not (t.case_id = any (p_case_ids));
    end if;
    if v_factor is not null then
      update case_targets set raised_pct = deadline_pct * (v_factor - 1)
      where month = p_month and generation = v_gen and stream = v_stream
        and (p_case_ids is null or case_id = any (p_case_ids));
      continue;
    end if;
    v_deficit := v_req - coalesce((select sum(t.final_pct * t.amount_before_vat_egp)
                                   from case_targets t where t.month = p_month and t.generation = v_gen
                                     and t.stream = v_stream), 0);
    -- Dates below the requirement: the extra is spread over every started case
    -- in proportion to what its dates already ask of it, none past 100%. What
    -- a case at 100% cannot take goes round again to the others.
    for v_round in 1..60 loop
      exit when v_deficit is null or v_deficit <= 1;
      select coalesce(sum(t.deadline_pct * t.amount_before_vat_egp), 0),
             coalesce(sum((1 - t.current_poc - t.deadline_pct - t.raised_pct) * t.amount_before_vat_egp), 0)
        into v_dates, v_room
      from case_targets t join cases c on c.id = t.case_id
      where t.month = p_month and t.generation = v_gen and t.stream = v_stream
        and (p_case_ids is null or t.case_id = any (p_case_ids))
        and t.override_pct is null
        and (t.current_poc > 0 or c.status = 'in_progress')
        and not exists (select 1 from case_target_holds h where h.case_id = t.case_id and h.active)
        and exists (select 1 from case_current_pms cp where cp.case_id = t.case_id)
        and 1 - t.current_poc - t.deadline_pct - t.raised_pct > 0.00001;
      exit when v_room <= 1;
      -- started cases whose dates ask nothing this month share by what they have left
      update case_targets t
        set raised_pct = t.raised_pct + least(
              1 - t.current_poc - t.deadline_pct - t.raised_pct,
              case when v_dates > 0 then t.deadline_pct * v_deficit / v_dates
                   else (1 - t.current_poc - t.deadline_pct - t.raised_pct) * least(1, v_deficit / v_room) end)
      from cases c
      where c.id = t.case_id
        and t.month = p_month and t.generation = v_gen and t.stream = v_stream
        and (p_case_ids is null or t.case_id = any (p_case_ids))
        and t.override_pct is null
        and (t.current_poc > 0 or c.status = 'in_progress')
        and not exists (select 1 from case_target_holds h where h.case_id = t.case_id and h.active)
        and exists (select 1 from case_current_pms cp where cp.case_id = t.case_id)
        and 1 - t.current_poc - t.deadline_pct - t.raised_pct > 0.00001;
      v_deficit := v_req - coalesce((select sum(t.final_pct * t.amount_before_vat_egp)
                                     from case_targets t where t.month = p_month and t.generation = v_gen
                                       and t.stream = v_stream), 0);
    end loop;
  end loop;
  return v_n;
end $$;
revoke execute on function public.target_recalc(date, uuid[]) from public, anon, authenticated;

-- Progress with no target (0076) and its twin over the saved figures: the
-- start is the snapshot.
create or replace function public.month_extra_progress(p_month date)
returns table (
  case_id uuid, case_ref text, unit_code text, scope text, stream public.ew_stream, case_status public.case_status,
  pm_names text, pm_ids uuid[], contractor text, amount_before_vat_egp numeric, poc_start numeric, poc_now numeric
)
language sql stable set search_path = public as $$
  with dated as (
    select p.case_id, p.poc, p.entered_at,
           case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end as day
    from poc_updates p
  ),
  moved as (
    select distinct d.case_id from dated d
    where d.day >= p_month and d.day < (p_month + interval '1 month')::date
  ),
  figures as (
    select m.case_id,
           coalesce((select s.poc from month_poc_start s where s.month = p_month and s.case_id = m.case_id),
                    (select d.poc from dated d where d.case_id = m.case_id and d.day < p_month
                     order by d.entered_at desc limit 1), 0) as poc_start,
           (select d.poc from dated d where d.case_id = m.case_id and d.day < (p_month + interval '1 month')::date
            order by d.entered_at desc limit 1) as poc_now
    from moved m
  )
  select c.id, c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service), c.stream, c.status,
         cp.pm_names, cp.pm_ids, ag.contractor, c.amount_before_vat_egp, f.poc_start, f.poc_now
  from figures f
  join cases c on c.id = f.case_id
  left join case_current_pms cp on cp.case_id = c.id
  left join case_agreement_totals ag on ag.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
    and f.poc_now > f.poc_start
    -- External furniture is out of Targets: its progress is not counted either (0053)
    and not public.target_excluded(coalesce(c.scope_of_work, c.service))
    and not exists (
      select 1 from case_targets t
      join target_months tm on tm.month = t.month and tm.generation = t.generation
      where t.month = p_month and t.case_id = c.id)
$$;
revoke execute on function public.month_extra_progress(date) from public, anon;
grant execute on function public.month_extra_progress(date) to authenticated;

-- Its twin over the saved figures (0061), with the same change.
create or replace function public.month_extra_progress_saved(p_month date)
returns table (
  case_id uuid, case_ref text, unit_code text, scope text, stream ew_stream,
  case_status case_status, pm_names text, pm_ids uuid[], contractor text,
  amount_before_vat_egp numeric, poc_start numeric, poc_now numeric
)
language sql stable set search_path = public as $$
  with dated as (
    select p.case_id, p.poc, p.entered_at,
           case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end as day
    from poc_updates p
  ),
  moved as (
    select distinct d.case_id from dated d
    where d.day >= p_month and d.day < (p_month + interval '1 month')::date
  ),
  figures as (
    select m.case_id,
           coalesce((select s.poc from month_poc_start s where s.month = p_month and s.case_id = m.case_id),
                    (select d.poc from dated d where d.case_id = m.case_id and d.day < p_month
                     order by d.entered_at desc limit 1), 0) as poc_start,
           (select d.poc from dated d where d.case_id = m.case_id and d.day < (p_month + interval '1 month')::date
            order by d.entered_at desc limit 1) as poc_now
    from moved m
  )
  select c.id, c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service), c.stream, c.status,
         cf.pm_names, cf.pm_ids, cf.contractor, c.amount_before_vat_egp, f.poc_start, f.poc_now
  from figures f
  join cases c on c.id = f.case_id
  left join case_figures cf on cf.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
    and f.poc_now > f.poc_start
    -- External furniture is out of Targets: its progress is not counted either (0053)
    and not public.target_excluded(coalesce(c.scope_of_work, c.service))
    and not exists (
      select 1 from case_targets t
      join target_months tm on tm.month = t.month and tm.generation = t.generation
      where t.month = p_month and t.case_id = c.id)
$$;

revoke all on function public.month_extra_progress_saved(date) from public, anon;
grant execute on function public.month_extra_progress_saved(date) to authenticated, service_role;

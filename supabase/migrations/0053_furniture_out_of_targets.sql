-- The owner, 2026-12-09 (plan 049, step 4): External furniture is out of
-- Targets completely. A case whose scope is External furniture gets no target
-- and is not counted in the requirement, the achieved figures or the totals:
-- it is left out when the targets are worked out, and its progress is left out
-- of "progress with no target". The case stays in the register as it is.
--
-- "Its scope" is what the tool shows as the scope everywhere: scope_of_work,
-- or the iGouna service when no scope is set. A case with several scopes that
-- mentions furniture among other works is a works case and keeps its target.
--
-- Nothing already issued is touched: a month keeps its targets until the admin
-- generates or resets it. The rest of target_recalc is 0048's, unchanged.

create or replace function public.target_excluded(p_scope text) returns boolean
language sql immutable set search_path = public as $$
  select lower(regexp_replace(btrim(coalesce(p_scope, '')), '\s+', ' ', 'g')) = 'external furniture'
$$;
revoke execute on function public.target_excluded(text) from public, anon;
grant execute on function public.target_excluded(text) to authenticated;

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
             coalesce(public.poc_before(c.id, p_month), 0) as poc,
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
           coalesce((select d.poc from dated d where d.case_id = m.case_id and d.day < p_month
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
  where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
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

-- Plan 040 (owner, 2026-12-07): targets are worked out from the progress each
-- case STARTED the month with; Before Delivery cases follow two rules by scope;
-- the admin holds a case's target, and resets / recalculates a month for every
-- PM or for chosen PMs, also after it was issued (until the month ends); the
-- review counts progress on cases that have no target (added mid-month).

-- ---------------------------------------------------------------- target holds
-- "No target on this case until I say so." One row per case ever held; a
-- released hold stays as a row with active = false.
create table public.case_target_holds (
  case_id uuid primary key references public.cases (id) on delete cascade,
  note text not null check (char_length(btrim(note)) >= 3),
  active boolean not null default true,
  set_by uuid references public.profiles (id),
  set_at timestamptz not null default now()
);
alter table public.case_target_holds enable row level security;
-- read with the case; written only by set_target_hold (no write policy)
create policy case_target_holds_select on public.case_target_holds
  for select using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));
create trigger case_target_holds_audit
  after insert or delete or update on public.case_target_holds
  for each row execute function public.audit_row('case_id', 'case_id');

-- ---------------------------------------------------------------- helpers
-- The progress a case had before a day: a figure typed in the tool is dated the
-- day it was typed (Cairo); one loaded from a sheet, its week.
create or replace function public.poc_before(p_case_id uuid, p_day date) returns numeric
language sql stable security definer set search_path = public as $$
  select p.poc from poc_updates p
  where p.case_id = p_case_id
    and (case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end) < p_day
  order by p.entered_at desc
  limit 1
$$;
revoke execute on function public.poc_before(uuid, date) from public, anon, authenticated;

-- Before Delivery scopes fall in two groups. 'building': the unit's own built
-- area (unit extension, outdoor room, interiors, architectural modifications,
-- BUA). 'other': swimming pool, landscape, SOG, jetty and the rest.
create or replace function public.bd_target_group(p_scope text) returns text
language sql immutable set search_path = public as $$
  select case when coalesce(p_scope, '') ~* '(extension|outdoor|interior|arch|bua)' then 'building' else 'other' end
$$;

-- ---------------------------------------------------------------- the month lock
-- An issued month can still be corrected until it ends; after that it is history.
create or replace function public.assert_target_month_open(p_month date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change targets.' using errcode = '42501';
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Choose a month.' using errcode = '23514';
  end if;
  if exists (select 1 from target_months where month = p_month and status = 'issued')
     and (p_month + interval '1 month')::date <= public.schedule_today() then
    raise exception 'This month was issued and has ended: it can no longer change.' using errcode = '23514';
  end if;
end $$;
revoke execute on function public.assert_target_month_open(date) from public, anon, authenticated;

-- ---------------------------------------------------------------- the calculation
-- p_case_ids null: a fresh set for the whole month (a new generation).
-- Otherwise: only those cases are worked out again, inside the current set;
-- every other case keeps its target (and its override).
create or replace function public.target_recalc(p_month date, p_case_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_month_end date := (p_month + interval '1 month' - interval '1 day')::date;
  v_stream public.ew_stream;
  v_deficit numeric;
  r record;
  v_add numeric;
  v_n integer;
  v_gen integer;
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
             when o.stream = 'after_delivery' then
               case
                 when o.max_planned is null or coalesce(o.actual_start, o.planned_start) is null then 0
                 when v_month_end >= o.max_planned or o.max_planned <= coalesce(o.actual_start, o.planned_start) then 1
                 else greatest(0, least(1, (v_month_end - coalesce(o.actual_start, o.planned_start))::numeric
                                           / (o.max_planned - coalesce(o.actual_start, o.planned_start))))
               end - o.poc
             when o.deadline is null then 0
             -- past its end: the whole remainder
             when o.months_left < 1 then 1 - o.poc
             -- the unit's own built area: nothing until a first progress is in,
             -- then what is left in equal monthly parts up to the end
             when o.grp = 'building' then
               case when o.poc > 0 then (1 - o.poc) / o.months_left else 0 end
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
             case
               when c.stream = 'after_delivery' then c.max_planned
               -- the building group ends at its own planned finish; the rest at the delivery
               when public.bd_target_group(coalesce(c.scope_of_work, c.service)) = 'building'
                 then coalesce(c.max_planned, u.delivery_date)
               else coalesce(u.delivery_date, c.max_planned)
             end as deadline
      from case_overview c
      left join units u on u.unit_code = c.unit_code
      left join case_target_holds h on h.case_id = c.id and h.active
      where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
        and coalesce(c.amount_before_vat_egp, 0) > 0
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

  -- raise per stream until the requirement is met, on the cases just worked out
  foreach v_stream in array array['after_delivery', 'before_delivery']::public.ew_stream[] loop
    select coalesce(q.amount_egp, 0) - coalesce((select sum(t.final_pct * t.amount_before_vat_egp)
                                                 from case_targets t where t.month = p_month and t.generation = v_gen
                                                   and t.stream = v_stream), 0)
      into v_deficit
    from (select 1) x left join target_requirements q on q.month = p_month and q.stream = v_stream;
    continue when v_deficit is null or v_deficit <= 0;
    for r in
      select t.case_id, t.amount_before_vat_egp, 1 - t.current_poc - t.deadline_pct as room
      from case_targets t join cases c on c.id = t.case_id
      where t.month = p_month and t.generation = v_gen and t.stream = v_stream
        and (p_case_ids is null or t.case_id = any (p_case_ids))
        and (t.current_poc > 0 or c.status = 'in_progress')
        and not exists (select 1 from case_target_holds h where h.case_id = t.case_id and h.active)
        and 1 - t.current_poc - t.deadline_pct > 0.00001
      order by t.deadline_date nulls last, t.case_id
    loop
      exit when v_deficit <= 0;
      v_add := least(r.room, v_deficit / r.amount_before_vat_egp);
      update case_targets set raised_pct = v_add
      where month = p_month and generation = v_gen and case_id = r.case_id;
      v_deficit := v_deficit - v_add * r.amount_before_vat_egp;
    end loop;
  end loop;
  return v_n;
end $$;
revoke execute on function public.target_recalc(date, uuid[]) from public, anon, authenticated;

-- Generate: the whole month, a fresh set. Also the "reset" of an issued month
-- that has not ended: it stays issued and the PMs see the new figures at once.
create or replace function public.generate_targets(p_month date) returns integer
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_target_month_open(p_month);
  return public.target_recalc(p_month, null);
end $$;

-- Reset and recalculate for chosen PMs (null or empty: everyone). Only the
-- cases those PMs hold now are worked out again; overrides on them are cleared.
create or replace function public.recalculate_targets(p_month date, p_pm_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_cases uuid[];
begin
  perform public.assert_target_month_open(p_month);
  if p_pm_ids is null or cardinality(p_pm_ids) = 0 then
    return public.target_recalc(p_month, null);
  end if;
  select coalesce(array_agg(distinct a.case_id), '{}') into v_cases
  from assignments a
  where a.pm_id = any (p_pm_ids) and a.to_date is null and a.assignment_type in ('current', 'shared');
  return public.target_recalc(p_month, v_cases);
end $$;
revoke execute on function public.recalculate_targets(date, uuid[]) from public, anon;
grant execute on function public.recalculate_targets(date, uuid[]) to authenticated;

-- Hold a case's target, or release it. The months still open (this one and
-- later ones already generated) are worked out again for that case at once.
create or replace function public.set_target_hold(p_case_id uuid, p_on boolean, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can hold a target.' using errcode = '42501';
  end if;
  if not exists (select 1 from cases where id = p_case_id and category = 'works') then
    raise exception 'That case was not found.' using errcode = 'P0002';
  end if;
  if p_on then
    if p_note is null or char_length(btrim(p_note)) < 3 then
      raise exception 'A note is required.' using errcode = '23514';
    end if;
    insert into case_target_holds (case_id, note, set_by) values (p_case_id, btrim(p_note), auth.uid())
    on conflict (case_id) do update set note = excluded.note, active = true, set_by = excluded.set_by, set_at = now();
  else
    update case_target_holds set active = false, set_by = auth.uid(), set_at = now() where case_id = p_case_id;
  end if;
  for m in
    select month from target_months
    where generation > 0 and (month + interval '1 month')::date > public.schedule_today()
  loop
    perform public.target_recalc(m.month, array[p_case_id]);
  end loop;
end $$;
revoke execute on function public.set_target_hold(uuid, boolean, text) from public, anon;
grant execute on function public.set_target_hold(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- the view: the hold shows
-- Same columns as before, then two more at the end.
create or replace view public.month_targets
with (security_invoker = true) as
select t.month,
       t.generation,
       t.case_id,
       t.stream,
       t.amount_before_vat_egp,
       t.current_poc,
       t.deadline_date,
       t.deadline_pct,
       t.raised_pct,
       t.proposal_pct,
       t.override_pct,
       t.override_note,
       t.override_by,
       t.final_pct,
       m.status as month_status,
       c.case_ref,
       c.unit_code,
       coalesce(c.scope_of_work, c.service) as scope,
       c.status as case_status,
       cp.pm_names,
       cp.pm_ids,
       t.final_pct * t.amount_before_vat_egp as final_egp,
       coalesce(l.poc_current, t.current_poc) as poc_now,
       ag.contractor,
       coalesce(h.active, false) as target_hold,
       h.note as target_hold_note
from public.case_targets t
join public.target_months m on m.month = t.month and m.generation = t.generation
join public.cases c on c.id = t.case_id
left join public.case_current_pms cp on cp.case_id = t.case_id
left join public.case_latest_poc l on l.case_id = t.case_id
left join public.case_agreement_totals ag on ag.case_id = t.case_id
left join public.case_target_holds h on h.case_id = t.case_id and h.active;

-- ---------------------------------------------------------------- the review: progress with no target
-- Cases that gained progress during the month and have no target in it (added
-- or first assigned mid-month, or left out when the targets were made): what
-- they gained counts for the PM beside the targets. The caller's own RLS.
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
    and not exists (
      select 1 from case_targets t
      join target_months tm on tm.month = t.month and tm.generation = t.generation
      where t.month = p_month and t.case_id = c.id)
$$;
revoke execute on function public.month_extra_progress(date) from public, anon;
grant execute on function public.month_extra_progress(date) to authenticated;

-- 0062_my_open_totals
-- Plan 060 step 1: the totals over a project manager's open cases, added up
-- here in one read.
--
-- The cases list read every open case of the person (figures), every case
-- with progress this month and every target of the month into the server and
-- added them up there: five to eight reads of hundreds of rows on each
-- opening of the list, a sixth of the list's processing on the free hosting
-- plan and a third of its wait. The sums are the same ones, compared for the
-- test project manager before the old reads were removed (plan 060) and fixed
-- in my_open_totals.test.sql.
--
-- The caller's own read rules decide the cases (security invoker), as they did
-- through the API. `p_saved`: what `case_figures_settle()` answered (DECISIONS
-- 0066): the saved figures, or the live calculation.

create or replace function public.my_open_totals(
  p_week_start date,
  p_month date,
  p_saved boolean
)
returns table (
  open_cases integer,
  total_amount numeric,
  earned numeric,
  has_targets boolean,
  month_total numeric,
  total_achieved numeric,
  not_updated integer
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  -- a day early, so the hours between El Gouna's midnight and UTC's are never missed
  v_since timestamptz := (p_month::timestamp at time zone 'UTC') - interval '1 day';
begin
  if p_saved then
    return query
    with open_ as materialized (
      select c.id,
        coalesce(c.amount_before_vat_egp, 0) as amount,
        coalesce(c.poc_current, 0) as poc,
        c.poc_week_start
      from public.case_saved c
      where c.category = 'works'
        and c.record_class <> 'historic'
        and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
        and c.id is not null
    ),
    issued as materialized (
      select t.case_id, t.final_egp
      from public.month_targets_saved t
      where t.month = p_month and t.month_status = 'issued'
    ),
    gained as materialized (
      select g.case_id, g.achieved_egp
      from public.case_month_progress g
      where g.achieved_egp > 0
        and g.case_id in (
          select u.case_id from public.poc_updates u
          where u.entered_at >= v_since or u.week_start >= p_month
        )
    )
    select
      count(*)::integer,
      coalesce(sum(o.amount), 0),
      coalesce(sum(o.poc * o.amount), 0),
      exists (select 1 from issued),
      coalesce(sum(i.final_egp), 0),
      coalesce(sum(g.achieved_egp), 0),
      (count(*) filter (where o.poc_week_start is null or o.poc_week_start < p_week_start))::integer
    from open_ o
    left join (select distinct on (x.case_id) x.case_id, x.final_egp from issued x order by x.case_id) i
      on i.case_id = o.id
    left join (select distinct on (x.case_id) x.case_id, x.achieved_egp from gained x order by x.case_id) g
      on g.case_id = o.id;
  else
    return query
    with open_ as materialized (
      select c.id,
        coalesce(c.amount_before_vat_egp, 0) as amount,
        coalesce(c.poc_current, 0) as poc,
        c.poc_week_start
      from public.case_overview c
      where c.category = 'works'
        and c.record_class <> 'historic'
        and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
        and c.id is not null
    ),
    issued as materialized (
      select t.case_id, t.final_egp
      from public.month_targets t
      where t.month = p_month and t.month_status = 'issued'
    ),
    gained as materialized (
      select g.case_id, g.achieved_egp
      from public.case_month_progress g
      where g.achieved_egp > 0
        and g.case_id in (
          select u.case_id from public.poc_updates u
          where u.entered_at >= v_since or u.week_start >= p_month
        )
    )
    select
      count(*)::integer,
      coalesce(sum(o.amount), 0),
      coalesce(sum(o.poc * o.amount), 0),
      exists (select 1 from issued),
      coalesce(sum(i.final_egp), 0),
      coalesce(sum(g.achieved_egp), 0),
      (count(*) filter (where o.poc_week_start is null or o.poc_week_start < p_week_start))::integer
    from open_ o
    left join (select distinct on (x.case_id) x.case_id, x.final_egp from issued x order by x.case_id) i
      on i.case_id = o.id
    left join (select distinct on (x.case_id) x.case_id, x.achieved_egp from gained x order by x.case_id) g
      on g.case_id = o.id;
  end if;
end;
$$;

revoke all on function public.my_open_totals(date, date, boolean) from public, anon;
grant execute on function public.my_open_totals(date, date, boolean) to authenticated, service_role;

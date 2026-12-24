-- 0087_due_actions_pick
-- Plan 090: the PM filter of Due actions is a tick list, as on the cases list
-- (plan 088): several PMs at once, or all but some.
--
-- `p_pm` was one name (the PMs of a case as the list shows them) and is now a
-- pick, the text the address carries: `a|b` only these, `!a|b` all but these,
-- `none` the cases with no PM. One name alone reads as it always did, so an
-- address saved before opens the same list. The rules of the boxes are not
-- touched: the function below is 0064's with its four comparisons of the PM
-- replaced by `pick_allows`.

-- Whether a value passes a pick. No pick: everything passes.
create or replace function public.pick_allows(p_pick text, p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when coalesce(p_pick, '') = '' then true
    when left(p_pick, 1) = '!' then
      not (coalesce(nullif(p_value, ''), 'none') = any (string_to_array(substr(p_pick, 2), '|')))
    else coalesce(nullif(p_value, ''), 'none') = any (string_to_array(p_pick, '|'))
  end
$$;

revoke all on function public.pick_allows(text, text) from public, anon;
grant execute on function public.pick_allows(text, text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.due_actions(p_saved boolean, p_order text[], p_check text DEFAULT NULL::text, p_pm text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_keys constant text[] := array[
    'no_pm', 'not_set_up', 'no_contractual_duration', 'no_planned_duration', 'stale_progress',
    'delayed', 'at_100', 'welcome_email_due', 'handover_email_due', 'request_waiting',
    'no_client_email', 'no_paid_date', 'placeholder'];
  v_pm text := nullif(p_pm, '');
  v_result jsonb;
begin
  -- the source is one of two fixed names: the saved figures or the live calculation
  execute format($q$
    with open_ as materialized (
      select c.id, c.case_ref, c.unit_code, c.quotation_id, c.stream::text as stream,
        c.scope_of_work, c.service, c.status::text as status, c.pm_names, c.client_email,
        c.contractual_duration_days, c.duration_days, c.invoice_paid_on,
        coalesce(c.poc_current, 0) as poc, c.poc_current, c.poc_week_start,
        c.schedule_status, c.max_contractual, c.placeholder_invoice_number
      from public.%I c
      where c.category = 'works'
        and c.record_class <> 'historic'
        and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
        and c.id is not null
    ),
    due as materialized (
      select e.case_id,
        bool_or(e.kind = 'welcome') as welcome,
        bool_or(e.kind = 'handover') as handover
      from public.case_email_status e
      where e.email_state = 'due'
      group by e.case_id
    ),
    asked as materialized (
      select distinct r.case_id from public.case_requests r where r.status = 'waiting'
    ),
    flagged as materialized (
      select o.*,
        array_remove(array[
          case when coalesce(o.pm_names, '') = '' then 'no_pm' end,
          case when o.stream is null or coalesce(o.scope_of_work, '') !~ '\S' then 'not_set_up' end,
          case when coalesce(o.contractual_duration_days, 0) = 0 then 'no_contractual_duration' end,
          -- Before Delivery works follow the unit's delivery: no planned duration or paid date asked
          case when coalesce(o.duration_days, 0) = 0 and o.stream is distinct from 'before_delivery'
            then 'no_planned_duration' end,
          case when o.status = 'in_progress' and o.poc < 1
              and (o.poc_week_start is null or $1 - o.poc_week_start > 30)
            then 'stale_progress' end,
          case when o.status in ('in_progress', 'not_started') and o.poc < 1
              and o.schedule_status = 'delayed'
            then 'delayed' end,
          case when o.status in ('in_progress', 'not_started') and o.poc >= 1 then 'at_100' end,
          case when d.welcome then 'welcome_email_due' end,
          case when d.handover then 'handover_email_due' end,
          case when a.case_id is not null then 'request_waiting' end,
          case when coalesce(o.client_email, '') !~ '\S' then 'no_client_email' end,
          case when o.invoice_paid_on is null and o.stream is distinct from 'before_delivery'
            then 'no_paid_date' end,
          case when o.placeholder_invoice_number then 'placeholder' end
        ], null) as keys
      from open_ o
      left join due d on d.case_id = o.id
      left join asked a on a.case_id = o.id
    ),
    counted as materialized (
      select k.key,
        count(*) as every_pm,
        count(*) filter (where public.pick_allows($2, f.pm_names)) as chosen_pm
      from flagged f
      cross join lateral unnest(f.keys) as k(key)
      group by k.key
    ),
    opened as materialized (
      select case
        when $3 = 'newsletter_due' then null
        when $3 = any ($5) then $3
        else coalesce(
          (select o.key
           from unnest($4) with ordinality as o(key, at)
           join counted n on n.key = o.key and n.every_pm > 0
           order by o.at
           limit 1),
          'no_pm')
      end as key
    )
    select jsonb_build_object(
      'open', (select count(*) from flagged f where public.pick_allows($2, f.pm_names)),
      'clean', (select count(*) from flagged f
                where (public.pick_allows($2, f.pm_names)) and cardinality(f.keys) = 0),
      'pm_names', coalesce((
        select jsonb_agg(n.pm_names order by n.pm_names collate "C")
        from (select distinct f.pm_names from flagged f where coalesce(f.pm_names, '') <> '') n
      ), '[]'::jsonb),
      'counts', coalesce((select jsonb_object_agg(n.key, n.chosen_pm) from counted n), '{}'::jsonb),
      'active', (select key from opened),
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', f.id, 'case_ref', f.case_ref, 'unit_code', f.unit_code,
          'quotation_id', f.quotation_id, 'stream', f.stream,
          'scope_of_work', f.scope_of_work, 'service', f.service, 'status', f.status,
          'schedule_status', f.schedule_status, 'pm_names', f.pm_names,
          'poc_current', f.poc_current, 'poc_week_start', f.poc_week_start,
          'max_contractual', f.max_contractual) order by f.id)
        from flagged f
        where (select key from opened) = any (f.keys)
          and (public.pick_allows($2, f.pm_names))
      ), '[]'::jsonb)
    )
  $q$, case when p_saved then 'case_saved' else 'case_overview' end)
  into v_result
  using public.schedule_today(), v_pm, p_check, coalesce(p_order, v_keys), v_keys;
  return v_result;
end;
$function$;

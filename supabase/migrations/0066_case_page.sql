-- 0066_case_page
-- Plan 061 step 4: what a case page needs from the case's id, in one read.
--
-- Opening a case made fifteen separate reads for a project manager (twenty-two
-- for the admin): the case, who holds it, its assignments, the PM list, the
-- zones' teams, the month's target, the unit's other cases, and on the first
-- tab its requests, holds and sequence of works. Each read costs about a
-- millisecond of processing on the free hosting plan whatever its size, and
-- two of them could only start after the case had arrived.
--
-- This function answers them together. Every part is the same rows the
-- separate reads returned, under the caller's own read rules (security
-- invoker; `holds_case`, `my_pm_scope` and `case_figures_settle` keep their
-- own rules): compared value by value with the separate reads before the page
-- was switched (plan 061), and fixed in case_page.test.sql.
--
-- `p_month`: the month whose target the page shows. `p_work`: the first tab
-- (Status and schedule) is open, so its requests, holds and links are wanted.
-- `p_pms`: the PM list is wanted (not for a viewer).
-- `saved`: what `case_figures_settle()` answered (DECISIONS 0066): the case's
-- figures come from the saved copy, or from the live calculation.

create or replace function public.case_page(
  p_id uuid,
  p_month date,
  p_work boolean default true,
  p_pms boolean default true
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  v_saved boolean := coalesce(public.case_figures_settle(), false);
  v_case jsonb;
  v_unit text;
  v_unit_cases jsonb := '[]'::jsonb;
  v_link jsonb;
  v_pred uuid;
  v_followers jsonb := '[]'::jsonb;
  v_follower_ids uuid[];
  v_result jsonb;
begin
  if v_saved then
    select to_jsonb(c) into v_case from public.case_saved c where c.id = p_id;
  else
    -- through the function that keeps its plan (0050)
    select to_jsonb(c) into v_case from public.case_overview_one(p_id) c;
  end if;
  if v_case is null then
    return jsonb_build_object('saved', v_saved, 'case', null);
  end if;

  -- the unit's other cases, to step to from the page
  v_unit := nullif(v_case ->> 'unit_code', '');
  if v_unit is not null then
    if v_saved then
      select coalesce(jsonb_agg(to_jsonb(x) order by x.category, x.invoice_id), '[]'::jsonb)
      into v_unit_cases
      from (
        select c.id, c.case_ref, c.quotation_id, c.scope_of_work, c.service, c.status,
               c.poc_current, c.category, c.invoice_id
        from public.case_saved c
        where c.unit_code = v_unit and c.record_class <> 'historic'
        order by c.category, c.invoice_id
        limit 60
      ) x;
    else
      select coalesce(jsonb_agg(to_jsonb(x) order by x.category, x.invoice_id), '[]'::jsonb)
      into v_unit_cases
      from (
        select c.id, c.case_ref, c.quotation_id, c.scope_of_work, c.service, c.status,
               c.poc_current, c.category, c.invoice_id
        from public.case_overview c
        where c.unit_code = v_unit and c.record_class <> 'historic'
        order by c.category, c.invoice_id
        limit 60
      ) x;
    end if;
  end if;

  v_result := jsonb_build_object(
    'saved', v_saved,
    'case', v_case,
    'unit_cases', v_unit_cases,
    'holds', public.holds_case(p_id),
    'scope', public.my_pm_scope(),
    'zone_teams', coalesce((
      select jsonb_object_agg(z.zone_key, t.name)
      from public.zone_teams z
      join public.teams t on t.id = z.team_id
      where t.name is not null and t.name <> ''
    ), '{}'::jsonb),
    'pms', case when p_pms then coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
      from public.project_managers p
      where p.is_active and not p.is_legacy
    ), '[]'::jsonb) else '[]'::jsonb end,
    'assignments', coalesce((
      select jsonb_agg(
        to_jsonb(a) || jsonb_build_object('project_manager', (
          select jsonb_build_object('id', p.id, 'name', p.name, 'is_active', p.is_active)
          from public.project_managers p where p.id = a.pm_id))
        order by a.created_at)
      from public.assignments a
      where a.case_id = p_id
    ), '[]'::jsonb),
    'target_month', (
      select jsonb_build_object('generation', m.generation, 'status', m.status)
      from public.target_months m where m.month = p_month),
    'targets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'generation', t.generation, 'final_pct', t.final_pct,
        'amount_before_vat_egp', t.amount_before_vat_egp))
      from public.case_targets t
      where t.month = p_month and t.case_id = p_id
    ), '[]'::jsonb)
  );

  if not p_work then
    return v_result;
  end if;

  -- Sequence of works: the case this one follows, and the ones following it
  select jsonb_build_object('predecessor_id', l.predecessor_id, 'relation', l.relation,
                            'lag_days', l.lag_days),
         l.predecessor_id
  into v_link, v_pred
  from public.case_links l where l.case_id = p_id;
  if v_pred is not null then
    if v_saved then
      select v_link || jsonb_build_object('predecessor', (
        select jsonb_build_object('case_ref', c.case_ref, 'scope_of_work', c.scope_of_work)
        from public.case_saved c where c.id = v_pred))
      into v_link;
    else
      select v_link || jsonb_build_object('predecessor', (
        select jsonb_build_object('case_ref', c.case_ref, 'scope_of_work', c.scope_of_work)
        from public.case_overview_one(v_pred) c))
      into v_link;
    end if;
  end if;

  select array_agg(l.case_id) into v_follower_ids
  from public.case_links l where l.predecessor_id = p_id;
  if v_follower_ids is not null then
    if v_saved then
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'case_ref', c.case_ref)
                                order by c.case_ref), '[]'::jsonb)
      into v_followers
      from public.case_saved c where c.id = any (v_follower_ids);
    else
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'case_ref', c.case_ref)
                                order by c.case_ref), '[]'::jsonb)
      into v_followers
      from public.case_overview_many(v_follower_ids) c;
    end if;
  end if;

  return v_result || jsonb_build_object(
    'link', v_link,
    'followers', v_followers,
    'requests', coalesce((
      select jsonb_agg(
        to_jsonb(r) || jsonb_build_object(
          'requester', (select jsonb_build_object('full_name', p.full_name)
                        from public.profiles p where p.id = r.requested_by),
          'decider', (select jsonb_build_object('full_name', p.full_name)
                      from public.profiles p where p.id = r.decided_by))
        order by r.requested_at desc)
      from public.case_requests r
      where r.case_id = p_id
    ), '[]'::jsonb),
    'hold_rows', coalesce((
      select jsonb_agg(to_jsonb(h) order by h.started_on desc)
      from public.case_holds h
      where h.case_id = p_id
    ), '[]'::jsonb),
    'hold_totals', (select to_jsonb(t) from public.case_hold_totals t where t.case_id = p_id)
  );
end;
$$;

revoke all on function public.case_page(uuid, date, boolean, boolean) from public, anon;
grant execute on function public.case_page(uuid, date, boolean, boolean) to authenticated, service_role;

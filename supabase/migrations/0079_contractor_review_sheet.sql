-- Plan 074: one read for the "contractor invoices review" download. A line
-- per contractor agreement of a works case (not historic), both streams, with
-- the progress the PM has recorded now. The caller's own rules apply
-- (security invoker): an admin and a viewer get every case, a PM their own.
-- One value comes back, so the API's 1,000-row limit does not cut it.

create function public.contractor_review_sheet()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_array(
        s.system || '-' || s.serial,
        s.quotation_id,
        s.subcontractor,
        s.serial,
        s.system,
        s.agreement_id,
        s.unit_code,
        s.stream,
        s.pm_names,
        s.poc,
        s.status
      )
      order by s.system, s.quotation_id, s.agreement_id
    ),
    '[]'::jsonb
  )
  from (
    select
      case a.finance_system when 'RE' then 'OD' else a.finance_system end as system,
      coalesce(a.subcontract_serial, '') as serial,
      coalesce(a.quotation_id, c.quotation_id) as quotation_id,
      a.subcontractor,
      a.agreement_id,
      c.unit_code,
      c.stream,
      c.status,
      (
        select string_agg(pm.name, ' / ' order by asg.assignment_type, pm.name)
        from public.assignments asg
        join public.project_managers pm on pm.id = asg.pm_id
        where asg.case_id = c.id
          and asg.to_date is null
          and asg.assignment_type in ('current', 'shared')
      ) as pm_names,
      coalesce(
        (
          select p.poc
          from public.poc_updates p
          where p.case_id = c.id
          order by p.entered_at desc
          limit 1
        ),
        0
      ) as poc
    from public.agreements a
    join public.cases c on c.id = a.case_id
    where c.category = 'works'
      and c.record_class <> 'historic'
  ) s
$$;

revoke all on function public.contractor_review_sheet() from public, anon;
grant execute on function public.contractor_review_sheet() to authenticated, service_role;

-- Plan 075: the read behind the admin's "Contractor invoices" review. The
-- browser reads the contractors' invoice files and asks, for the serials it
-- found, which agreements the tool holds: with the money the revenue rule
-- needs (the case's invoice before VAT, the agreement, the dry cost) and the
-- PM's progress at the start of the month, at its end and now.
--
-- Admin only: the dry cost is admin-only money (case_financials). Security
-- definer because month_start_poc is not open to callers; the function asks
-- is_admin() itself. A read: nothing is written. One JSON value comes back,
-- so the API's 1,000-row limit does not cut it.
--
-- p_keys: [["GS" | "OD", "<subcontract serial>"], ...]. The same serial is
-- used by more than one contractor, so every agreement of a system + serial
-- comes back with its subcontractor and the browser keeps the contractor the
-- file is from (src/features/contractor-invoices/match.ts).

create function public.contractor_invoice_lines(p_month date, p_keys jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_next date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_running boolean;
  v_out jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only an admin reviews the contractor invoices.' using errcode = '42501';
  end if;
  if p_month is null or p_keys is null or jsonb_typeof(p_keys) <> 'array' then
    raise exception 'A month and a list of serials are needed.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_keys) > 8000 then
    raise exception 'Too many serials in one request.' using errcode = '22023';
  end if;
  -- a month that has not ended yet: its "end" is the progress now
  v_running := v_next > public.schedule_today();

  select coalesce(
    jsonb_agg(
      jsonb_build_array(
        s.system, s.serial, s.subcontractor, s.agreement_id, s.quotation_id,
        s.case_ref, s.case_id, s.unit_code, s.stream, s.status, s.kind,
        s.agreement_egp, s.invoice_egp, s.dry_egp, s.dry_from,
        s.poc_start, case when v_running then s.poc_now else s.poc_end end, s.poc_now,
        s.pm_names
      )
      order by s.system, s.serial, s.agreement_id
    ),
    '[]'::jsonb
  )
  into v_out
  from (
    select
      k.system,
      k.serial,
      a.subcontractor,
      a.agreement_id,
      coalesce(a.quotation_id, c.quotation_id) as quotation_id,
      case when c.id is null then null else c.finance_system || '-' || c.invoice_id end as case_ref,
      c.id as case_id,
      c.unit_code,
      c.stream,
      c.status,
      case
        when c.id is null then 'no_case'
        when c.category <> 'works' then 'not_works'
        when c.record_class = 'historic' then 'historic'
        else 'works'
      end as kind,
      round(coalesce(a.total, 0) * coalesce(a.rate, 1), 2) as agreement_egp,
      c.amount_before_vat_egp as invoice_egp,
      coalesce(nullif(f.dry_cost_egp, 0), tot.egp) as dry_egp,
      case when nullif(f.dry_cost_egp, 0) is not null then 'record'
           when tot.egp is not null then 'agreements' end as dry_from,
      case when c.id is not null and c.category = 'works'
           then public.month_start_poc(c.id, v_month) end as poc_start,
      case when c.id is not null and c.category = 'works'
           then public.month_start_poc(c.id, v_next) end as poc_end,
      case when c.id is not null and c.category = 'works'
           then coalesce((select p.poc from public.poc_updates p
                          where p.case_id = c.id order by p.entered_at desc limit 1), 0) end as poc_now,
      (
        select string_agg(pm.name, ' / ' order by asg.assignment_type, pm.name)
        from public.assignments asg
        join public.project_managers pm on pm.id = asg.pm_id
        where asg.case_id = c.id
          and asg.to_date is null
          and asg.assignment_type in ('current', 'shared')
      ) as pm_names
    from (
      select distinct e ->> 0 as system, btrim(e ->> 1) as serial
      from jsonb_array_elements(p_keys) e
      where e ->> 0 in ('GS', 'OD') and btrim(coalesce(e ->> 1, '')) <> ''
    ) k
    join public.agreements a
      on a.finance_system = case k.system when 'OD' then 'RE' else 'GS' end
     and btrim(a.subcontract_serial) = k.serial
    left join public.cases c on c.id = a.case_id
    left join public.case_financials f on f.case_id = c.id
    left join lateral (
      select nullif(sum(coalesce(x.total, 0) * coalesce(x.rate, 1)), 0) as egp
      from public.agreements x
      where x.case_id = c.id
    ) tot on true
  ) s;

  return v_out;
end;
$$;

revoke all on function public.contractor_invoice_lines(date, jsonb) from public, anon;
grant execute on function public.contractor_invoice_lines(date, jsonb) to authenticated, service_role;

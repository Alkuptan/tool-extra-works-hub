-- One-time load of the data prepared from iGouna and the planning sheets
-- (brief/data/*.csv, see brief/DATA-DICTIONARY.md). Each function takes a chunk
-- of CSV rows as a JSON array whose keys are the CSV headers and whose values
-- are the raw CSV strings.
--
-- Callable only with the service key (scripts/load-initial-data.ts): signed-in
-- users, admins included, are refused. Every function can be re-run safely.

create or replace function public.assert_service_caller()
returns void
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null then
    raise exception 'The initial load runs from the server script only.' using errcode = '42501';
  end if;
end
$$;

create or replace function public.csv_bool(p text) returns boolean language sql immutable as $$
  select lower(coalesce(p, '')) in ('true', 't', 'yes', 'y', '1')
$$;
create or replace function public.csv_num(p text) returns numeric language sql immutable as $$
  select case when btrim(coalesce(p, '')) ~ '^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$' then btrim(p)::numeric end
$$;
create or replace function public.csv_date(p text) returns date language sql immutable as $$
  select case when btrim(coalesce(p, '')) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' then left(btrim(p), 10)::date end
$$;
create or replace function public.csv_text(p text) returns text language sql immutable as $$
  select nullif(btrim(coalesce(p, '')), '')
$$;

create or replace function public.seed_units(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  insert into units (unit_code, project, built_up_area, grace_period, contract_date, delivery_date, readiness_date,
                     snag_start_date, handover_notice_date, handover_date, sales_status, pm_status, cr_status, status)
  select distinct on (csv_text(r ->> 'unit'))
         csv_text(r ->> 'unit'), csv_text(r ->> 'project'), csv_num(r ->> 'built_up_area'),
         csv_num(r ->> 'grace_period')::int, csv_date(r ->> 'contract_date'), csv_date(r ->> 'delivery_date'),
         csv_date(r ->> 'readiness_date'), csv_date(r ->> 'qc_snag_list_start_date'),
         csv_date(r ->> 'handover_notice_date'), csv_date(r ->> 'handover_date'), csv_text(r ->> 'sales_status'),
         csv_text(r ->> 'pm_status'), csv_text(r ->> 'cr_status'), csv_text(r ->> 'status')
  from jsonb_array_elements(p_rows) r
  where csv_text(r ->> 'unit') is not null
  on conflict (unit_code) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.seed_project_managers(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  insert into project_managers (name, is_active, team, work_email, name_variants)
  select csv_text(r ->> 'pm_name'),
         case when csv_text(r ->> 'active') is null then csv_num(r ->> 'open_cases_current') > 0
              else csv_bool(r ->> 'active') end,
         csv_text(r ->> 'team'), csv_text(r ->> 'work_email'),
         coalesce(string_to_array(csv_text(r ->> 'name_variants'), '; '), '{}')
  from jsonb_array_elements(p_rows) r
  where csv_text(r ->> 'pm_name') is not null
  on conflict (name) do nothing;
  get diagnostics v_n = row_count;
  insert into project_managers (name, is_active, is_legacy)
  values ('Legacy (no record)', false, true) on conflict (name) do nothing;
  return v_n;
end $$;

-- Sheet status -> tool status. "On Track" is the sheet's word for a running
-- Before Delivery case; "Grace" (within the grace period) is treated as running.
create or replace function public.map_sheet_status(p_status text, p_poc numeric, p_is_fee boolean, p_class text)
returns public.case_status language sql immutable as $$
  select case
    when lower(coalesce(p_status, '')) = 'void' then 'void'
    when lower(coalesce(p_status, '')) = 'cancelled' then 'cancelled'
    when p_is_fee then 'fees'
    when lower(coalesce(p_status, '')) = 'fees' then 'fees'
    when lower(coalesce(p_status, '')) = 'completed' then 'completed'
    when lower(coalesce(p_status, '')) = 'hold' then 'hold'
    when lower(coalesce(p_status, '')) = 'not started' then 'not_started'
    when lower(coalesce(p_status, '')) in ('in progress', 'on track', 'grace')
      then case when coalesce(p_poc, 0) >= 1 then 'completed'
                when coalesce(p_poc, 0) > 0 then 'in_progress' else 'not_started' end
    when p_class = 'Historic' then 'completed'
    else 'unassigned'
  end::public.case_status
$$;

create or replace function public.seed_cases(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  with src as (
    select r,
           csv_text(r ->> 'finance_system') as fs,
           csv_num(r ->> 'invoice_id')::bigint as inv,
           csv_text(r ->> 'category') = 'Fees' as is_fee,
           csv_text(r ->> 'record_class') as rc
    from jsonb_array_elements(p_rows) r
  ), ins as (
    insert into cases (finance_system, invoice_id, quotation_id, invoice_date, client_id, client_name, igouna_unit_id,
      unit_code, sector, unit_type, service, subtotal_currency, vat_currency, total_currency, rate, discount,
      amount_before_vat_egp, total_incl_vat_egp, agreement_subtotal_egp, agreement_total_egp,
      igouna_completion_ratio, igouna_completion_date, in_igouna_report, placeholder_invoice_number,
      stream, category, fee_type, record_class, status, sheet_status, scope_of_work, zone, invoice_paid_on,
      actual_start, contractual_duration_days, duration_days, revised_finish, contractual_revised_finish,
      actual_finish, ew_expected_finish, client_email, handover_email_status, hold_reason, action_required, notes)
    select fs, inv, csv_num(r ->> 'quotation_id')::bigint, csv_date(r ->> 'invoice_date'),
      csv_num(r ->> 'client_id')::bigint, csv_text(r ->> 'client'), csv_num(r ->> 'unit_id')::bigint,
      csv_text(r ->> 'unit'), csv_text(r ->> 'sector'), csv_text(r ->> 'unit_type'), csv_text(r ->> 'service'),
      csv_num(r ->> 'subtotal_currency'), csv_num(r ->> 'vat_currency'), csv_num(r ->> 'total_currency'),
      csv_num(r ->> 'rate'), csv_num(r ->> 'discount'),
      -- sheet-only rows have no iGouna figure: keep the sheet's VAT-inclusive value as the total only
      csv_num(r ->> 'amount_before_vat_egp'),
      coalesce(csv_num(r ->> 'total_incl_vat_egp'), csv_num(r ->> 'value_incl_vat_sheet')),
      csv_num(r ->> 'agreement_subtotal_egp'), csv_num(r ->> 'agreement_total_egp'),
      csv_num(r ->> 'igouna_completion_ratio') / 100, csv_date(r ->> 'igouna_completion_date'),
      csv_bool(r ->> 'in_igouna_report'), csv_bool(r ->> 'placeholder_invoice_number'),
      case csv_text(r ->> 'stream') when 'After Delivery' then 'after_delivery'
                                    when 'Before Delivery' then 'before_delivery' end::public.ew_stream,
      case when is_fee then 'fees' else 'works' end::public.case_category,
      case when is_fee then
        case csv_text(r ->> 'fee_type')
          when 'Admin fees' then 'admin' when 'Design fees' then 'design'
          when 'Land utilization fees' then 'land_utilization' when 'Storage fees' then 'storage'
          when 'Violation fees' then 'violation' else 'other' end::public.fee_type end,
      case rc when 'Historic' then 'historic' when 'Backlog (open at finance)' then 'backlog' else 'active' end::public.record_class,
      public.map_sheet_status(csv_text(r ->> 'project_status'), csv_num(r ->> 'poc_current'), is_fee, rc),
      csv_text(r ->> 'project_status'), csv_text(r ->> 'scope_of_work'), csv_text(r ->> 'zone_sheet'),
      csv_date(r ->> 'invoice_paid_on'), csv_date(r ->> 'actual_start'),
      csv_num(r ->> 'contractual_duration_days')::int, csv_num(r ->> 'duration_days')::int,
      csv_date(r ->> 'revised_finish'), csv_date(r ->> 'contractual_revised_finish'),
      csv_date(r ->> 'actual_finish'), csv_date(r ->> 'ew_expected_finish'), csv_text(r ->> 'client_email'),
      csv_text(r ->> 'handover_email_status'), csv_text(r ->> 'hold_reason'), csv_text(r ->> 'action_required'),
      csv_text(r ->> 'notes')
    from src where fs in ('GS', 'RE') and inv is not null
    on conflict (finance_system, invoice_id) do nothing
    returning id, finance_system, invoice_id
  ), fin as (
    insert into case_financials (case_id, dry_cost_egp, dry_cost_before_tax_egp, dry_cost_source)
    select ins.id, csv_num(src.r ->> 'dry_cost_final_egp'), csv_num(src.r ->> 'dry_cost_before_tax_egp'),
           case csv_text(src.r ->> 'dry_cost_source') when 'iGouna' then 'igouna'
                when 'agreement total' then 'agreement_total' else 'none' end
    from ins join src on src.fs = ins.finance_system and src.inv = ins.invoice_id
    on conflict (case_id) do nothing
    returning 1
  )
  select count(*) into v_n from ins;
  return v_n;
end $$;

create or replace function public.seed_agreements(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  insert into agreements (finance_system, agreement_id, invoice_id, case_id, quotation_id, subcontract_serial,
    job_number, subcontractor, engineer, period_days, agreement_date, currency, rate, total)
  select csv_text(r ->> 'finance_system'), csv_num(r ->> 'agreement_id')::bigint, csv_num(r ->> 'invoice_id')::bigint,
    c.id, csv_num(r ->> 'quotation_id')::bigint, csv_text(r ->> 'subcontract_serial'), csv_text(r ->> 'job_number'),
    csv_text(r ->> 'subcontractor'), csv_text(r ->> 'engineer'), csv_num(r ->> 'period_days')::int,
    csv_date(r ->> 'agreement_date'), csv_text(r ->> 'currency'), csv_num(r ->> 'rate'), csv_num(r ->> 'total')
  from jsonb_array_elements(p_rows) r
  left join cases c on c.finance_system = csv_text(r ->> 'finance_system')
                   and c.invoice_id = csv_num(r ->> 'invoice_id')::bigint
  where csv_num(r ->> 'agreement_id') is not null
  on conflict (finance_system, agreement_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.seed_assignments(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  insert into assignments (case_id, pm_id, assignment_type, inferred, note)
  select c.id, pm.id,
         case when csv_text(r ->> 'assignment_type') like 'previous%' then 'previous'
              when csv_text(r ->> 'assignment_type') = 'shared' then 'shared' else 'current' end::public.assignment_type,
         csv_bool(r ->> 'inferred'), csv_text(r ->> 'note')
  from jsonb_array_elements(p_rows) r
  join cases c on c.case_ref = csv_text(r ->> 'case_ref')
  join project_managers pm on pm.name = csv_text(r ->> 'pm_name')
  where not exists (select 1 from assignments a where a.case_id = c.id and a.pm_id = pm.id);
  get diagnostics v_n = row_count;
  -- a handed-over assignment is closed; its date is unknown, so it gets the load date
  update assignments set to_date = current_date
  where assignment_type = 'previous' and to_date is null and inferred;
  return v_n;
end $$;

create or replace function public.seed_poc(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  insert into poc_updates (case_id, week_start, poc, source, entered_at)
  select c.id, csv_date(r ->> 'week_start'), round(csv_num(r ->> 'poc_cumulative'), 4), 'migration',
         -- entered_at orders the history: end of that week, so later weeks sort later
         (csv_date(r ->> 'week_start') + 6)::timestamptz
  from jsonb_array_elements(p_rows) r
  join cases c on c.case_ref = csv_text(r ->> 'case_ref')
  where csv_date(r ->> 'week_start') is not null and csv_num(r ->> 'poc_cumulative') between 0 and 1
    and not exists (select 1 from poc_updates p where p.case_id = c.id and p.week_start = csv_date(r ->> 'week_start')
                    and p.source = 'migration');
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke execute on function public.seed_units(jsonb) from public, anon, authenticated;
revoke execute on function public.seed_project_managers(jsonb) from public, anon, authenticated;
revoke execute on function public.seed_cases(jsonb) from public, anon, authenticated;
revoke execute on function public.seed_agreements(jsonb) from public, anon, authenticated;
revoke execute on function public.seed_assignments(jsonb) from public, anon, authenticated;
revoke execute on function public.seed_poc(jsonb) from public, anon, authenticated;
grant execute on function public.seed_units(jsonb) to service_role;
grant execute on function public.seed_project_managers(jsonb) to service_role;
grant execute on function public.seed_cases(jsonb) to service_role;
grant execute on function public.seed_agreements(jsonb) to service_role;
grant execute on function public.seed_assignments(jsonb) to service_role;
grant execute on function public.seed_poc(jsonb) to service_role;

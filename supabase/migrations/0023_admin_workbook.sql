-- "Download workbook now" on the Data feeds screen (docs/SPEC.md thing 19):
-- the admin's own copy of every feed table, finance figures included, read
-- with the admin's sign-in instead of a link key. Same columns as feed_csv
-- (0020); returned as plain CSV ("text/csv", 0022) so the web server passes
-- it straight to the browser, which builds the workbook.

create or replace function public.admin_feed_csv_raw(p_table text)
returns public."text/csv"
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_csv text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can download the workbook.' using errcode = '42501';
  end if;

  if p_table = 'cases' then
    select 'case_ref,finance_system,invoice_id,quotation_id,invoice_date,invoice_paid_on,unit_code,zone,sector,stream,'
        || 'category,fee_type,record_class,status,scope_of_work,service,pm_names,contractor,amount_before_vat_egp,'
        || 'total_incl_vat_egp,agreement_value_egp,poc_current,poc_week_start,backlog_egp,actual_start,planned_start,'
        || 'planned_finish,contract_finish,revised_finish,contractual_revised_finish,max_planned,max_contractual,'
        || 'target_today,pm_target_today,delayed_days,contractual_index,project_index,bd_window_start,bd_window_end,'
        || 'bd_target_today,bd_status,schedule_status,actual_finish,hold_reason'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(o.case_ref), csv_cell(o.finance_system), csv_cell(o.invoice_id::text), csv_cell(o.quotation_id::text),
             csv_cell(o.invoice_date::text), csv_cell(o.invoice_paid_on::text), csv_cell(o.unit_code), csv_cell(o.zone), csv_cell(o.sector),
             csv_cell(o.stream::text), csv_cell(o.category::text), coalesce(o.fee_type::text, ''), csv_cell(o.record_class::text), csv_cell(o.status::text),
             csv_cell(o.scope_of_work), csv_cell(o.service), csv_cell(o.pm_names), csv_cell(o.contractor),
             coalesce(o.amount_before_vat_egp::text, ''), coalesce(o.total_incl_vat_egp::text, ''),
             coalesce(o.agreement_value_egp::text, ''), coalesce(o.poc_current::text, ''),
             coalesce(o.poc_week_start::text, ''), coalesce(o.backlog_egp::text, ''), coalesce(o.actual_start::text, ''),
             coalesce(o.planned_start::text, ''), coalesce(o.planned_finish::text, ''),
             coalesce(o.contract_finish::text, ''), coalesce(o.revised_finish::text, ''),
             coalesce(o.contractual_revised_finish::text, ''), coalesce(o.max_planned::text, ''),
             coalesce(o.max_contractual::text, ''), coalesce(round(o.target_today, 4)::text, ''),
             coalesce(round(o.pm_target_today, 4)::text, ''), coalesce(round(o.delayed_days)::text, ''),
             coalesce(o.contractual_index, ''), coalesce(o.project_index, ''), coalesce(o.bd_window_start::text, ''),
             coalesce(o.bd_window_end::text, ''), coalesce(round(o.bd_target_today, 4)::text, ''),
             coalesce(o.bd_status, ''), coalesce(o.schedule_status, ''), coalesce(o.actual_finish::text, ''),
             csv_cell(o.hold_reason)), E'\n' order by o.finance_system, o.invoice_id), '')
      into v_csv
      from case_overview o
     where o.record_class <> 'historic';

  elsif p_table = 'pm_targets' then
    select 'month,case_ref,unit_code,stream,scope,pm_names,current_poc,target_points,target_egp'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(t.month::text), csv_cell(t.case_ref), csv_cell(t.unit_code), csv_cell(t.stream::text), csv_cell(t.scope),
             csv_cell(t.pm_names), csv_cell(t.current_poc::text), csv_cell(round(t.final_pct, 4)::text), csv_cell(round(t.final_egp, 2)::text)),
             E'\n' order by t.month, t.case_ref), '')
      into v_csv
      from month_targets t
     where t.month_status = 'issued';

  elsif p_table = 'contractor_targets' then
    select 'month,agreement,finance_system,contractor,site_engineer,unit_code,case_ref,scope,value_egp,'
        || 'progress_at_start,target_progress,progress_now,target_egp,achieved_egp'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(t.month::text), csv_cell(t.agreement_ref), csv_cell(t.finance_system), csv_cell(t.contractor),
             csv_cell(t.site_engineer), csv_cell(t.unit_code), csv_cell(t.case_ref), csv_cell(t.scope),
             csv_cell(round(t.value_egp, 2)::text), csv_cell(t.current_poc::text), csv_cell(round(t.final_pct, 4)::text),
             csv_cell(t.progress_now::text), csv_cell(round(t.target_egp, 2)::text), csv_cell(round(t.achieved_egp, 2)::text)),
             E'\n' order by t.month, t.contractor, t.site_engineer, t.unit_code, t.agreement_ref), '')
      into v_csv
      from contractor_month_targets t
     where t.month_status = 'issued';

  elsif p_table = 'units' then
    select 'unit_code,project,built_up_area,contract_date,delivery_date,grace_period,readiness_date,'
        || 'snag_start_date,handover_notice_date,handover_date,sales_status,pm_status,cr_status,status'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(u.unit_code), csv_cell(u.project), coalesce(u.built_up_area::text, ''),
             coalesce(u.contract_date::text, ''), coalesce(u.delivery_date::text, ''),
             coalesce(u.grace_period::text, ''), coalesce(u.readiness_date::text, ''),
             coalesce(u.snag_start_date::text, ''), coalesce(u.handover_notice_date::text, ''),
             coalesce(u.handover_date::text, ''), csv_cell(u.sales_status), csv_cell(u.pm_status),
             csv_cell(u.cr_status), csv_cell(u.status)), E'\n' order by u.unit_code), '')
      into v_csv
      from units u;

  elsif p_table = 'monthly_figures' then
    with months as (
      select month, stream from monthly_finance
      union select month, stream from monthly_sales_targets
    )
    select 'month,stream,sales_target,revenue,revenue_target,deferred,total_revenue,total_cogs'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(m.month::text), csv_cell(m.stream::text), coalesce(s.sales_target::text, ''), coalesce(f.revenue::text, ''),
             coalesce(f.revenue_target::text, ''), coalesce(f.deferred::text, ''),
             coalesce(g.revenue::text, ''), coalesce(g.cogs::text, '')),
             E'\n' order by m.month, m.stream), '')
      into v_csv
      from months m
      left join monthly_finance f on f.month = m.month and f.stream = m.stream
      left join monthly_sales_targets s on s.month = m.month and s.stream = m.stream
      left join monthly_gross_profit g on g.month = m.month;

  elsif p_table = 'product_counts' then
    select 'month,product,studied,paid'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(p.month::text), csv_cell(p.product), coalesce(p.studied::text, ''), coalesce(p.paid::text, '')),
             E'\n' order by p.month, p.product), '')
      into v_csv
      from monthly_product_counts p;

  else
    raise exception 'Unknown table.' using errcode = 'P0002';
  end if;
  return v_csv;
end $$;

revoke execute on function public.admin_feed_csv_raw(text) from public, anon;
grant execute on function public.admin_feed_csv_raw(text) to authenticated, service_role;

-- 0063_feeds_read_saved_figures
-- Plan 060 step 7: the Cases data feed reads the saved figures.
--
-- `feed_cases_part` worked the schedule of every case out on each call (1,000
-- cases a part, ten parts and more per download, once a day per team and on
-- every refresh of a workbook). `case_figures` already holds those figures
-- (plan 054). A case whose saved figures are today's and not marked as waiting
-- is read from `case_saved`; any other case is worked out now, as before, so
-- the feed never shows a figure older than the tool's own screens do.
-- The columns, their order and the text are unchanged (data_feeds.test.sql
-- compares the feed with the live calculation).

CREATE OR REPLACE FUNCTION public.feed_cases_part(p_key text, p_part integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_feed data_feed_keys%rowtype;
  v_rows text;
  v_today date := schedule_today();
begin
  if p_key is null or char_length(p_key) < 32 or p_part is null or p_part < 0 or p_part > 100 then
    return null;
  end if;
  select * into v_feed from data_feed_keys
   where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex') and revoked_at is null;
  if not found then return null; end if;
  if p_part = 0 then
    update data_feed_keys set last_used_at = now(), uses = uses + 1 where id = v_feed.id;
  end if;

  select string_agg(concat_ws(',',
           csv_cell(o.case_ref), csv_cell(o.finance_system), csv_cell(o.invoice_id::text), csv_cell(o.quotation_id::text),
           csv_cell(o.invoice_date::text), csv_cell(o.invoice_paid_on::text), csv_cell(o.unit_code), csv_cell(o.zone),
           csv_cell(o.sector), csv_cell(o.stream::text), csv_cell(o.category::text), coalesce(o.fee_type::text, ''),
           csv_cell(o.record_class::text), csv_cell(o.status::text), csv_cell(o.scope_of_work), csv_cell(o.service),
           csv_cell(o.pm_names), csv_cell(o.contractor),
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
           csv_cell(o.hold_reason)), E'\n' order by p.finance_system, p.invoice_id)
    into v_rows
    from (
      select c.id, c.finance_system, c.invoice_id,
        -- its saved figures are today's and nothing has changed since
        exists (select 1 from case_figures f
                where f.case_id = c.id and not f.stale and f.worked_day = v_today) as saved
      from cases c
      where c.record_class <> 'historic'
      order by c.finance_system, c.invoice_id
      limit 1000 offset p_part * 1000
    ) p
    -- one case at a time (offset 0 keeps it so): its saved figures, or, when
    -- they wait to be worked out again, its schedule worked out now
    cross join lateral (
      select
        s.case_ref, s.finance_system, s.invoice_id, s.quotation_id, s.invoice_date,
        s.invoice_paid_on, s.unit_code, s.zone, s.sector, s.stream, s.category, s.fee_type,
        s.record_class, s.status, s.scope_of_work, s.service, s.pm_names, s.contractor,
        s.amount_before_vat_egp, s.total_incl_vat_egp, s.agreement_value_egp, s.poc_current,
        s.poc_week_start, s.backlog_egp, s.actual_start, s.planned_start, s.planned_finish,
        s.contract_finish, s.revised_finish, s.contractual_revised_finish, s.max_planned,
        s.max_contractual, s.target_today, s.pm_target_today, s.delayed_days,
        s.contractual_index, s.project_index, s.bd_window_start, s.bd_window_end,
        s.bd_target_today, s.bd_status, s.schedule_status, s.actual_finish, s.hold_reason
      from case_saved s where p.saved and s.id = p.id
      union all
      select
        o2.case_ref, o2.finance_system, o2.invoice_id, o2.quotation_id, o2.invoice_date,
        o2.invoice_paid_on, o2.unit_code, o2.zone, o2.sector, o2.stream, o2.category,
        o2.fee_type, o2.record_class, o2.status, o2.scope_of_work, o2.service, o2.pm_names,
        o2.contractor, o2.amount_before_vat_egp, o2.total_incl_vat_egp, o2.agreement_value_egp,
        o2.poc_current, o2.poc_week_start, o2.backlog_egp, o2.actual_start, o2.planned_start,
        o2.planned_finish, o2.contract_finish, o2.revised_finish,
        o2.contractual_revised_finish, o2.max_planned, o2.max_contractual, o2.target_today,
        o2.pm_target_today, o2.delayed_days, o2.contractual_index, o2.project_index,
        o2.bd_window_start, o2.bd_window_end, o2.bd_target_today, o2.bd_status,
        o2.schedule_status, o2.actual_finish, o2.hold_reason
      from case_overview o2 where not p.saved and o2.id = p.id
      offset 0
    ) o;

  if p_part = 0 then
    return 'case_ref,finance_system,invoice_id,quotation_id,invoice_date,invoice_paid_on,unit_code,zone,sector,stream,'
        || 'category,fee_type,record_class,status,scope_of_work,service,pm_names,contractor,amount_before_vat_egp,'
        || 'total_incl_vat_egp,agreement_value_egp,poc_current,poc_week_start,backlog_egp,actual_start,planned_start,'
        || 'planned_finish,contract_finish,revised_finish,contractual_revised_finish,max_planned,max_contractual,'
        || 'target_today,pm_target_today,delayed_days,contractual_index,project_index,bd_window_start,bd_window_end,'
        || 'bd_target_today,bd_status,schedule_status,actual_finish,hold_reason'
        || coalesce(E'\n' || v_rows, '');
  end if;
  return coalesce(v_rows, '');
end $function$;

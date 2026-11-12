-- The Cases data feed in parts of 1,000 cases (docs/SPEC.md thing 19,
-- DECISIONS 0033). In one statement the cloud database needed ~3 s to work
-- out every case's schedule, past the 3 s limit for calls without a sign-in;
-- each part takes well under a second. The feed link asks for parts until an
-- empty one and joins them.
--
--   feed_cases_part(key, 0) → header + the first 1,000 cases
--   feed_cases_part(key, n) → the next 1,000 (no header), '' past the end
--   null                    → wrong or revoked key

create or replace function public.feed_cases_part(p_key text, p_part integer)
returns text
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_feed data_feed_keys%rowtype;
  v_rows text;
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
      select c.id, c.finance_system, c.invoice_id
      from cases c
      where c.record_class <> 'historic'
      order by c.finance_system, c.invoice_id
      limit 1000 offset p_part * 1000
    ) p
    -- one case at a time (offset 0 keeps it so): only these cases' schedules
    cross join lateral (select * from case_overview o2 where o2.id = p.id offset 0) o;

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
end $$;

revoke execute on function public.feed_cases_part(text, integer) from public;
-- the feed link calls this without a sign-in; it checks the key itself
grant execute on function public.feed_cases_part(text, integer) to anon, authenticated, service_role;

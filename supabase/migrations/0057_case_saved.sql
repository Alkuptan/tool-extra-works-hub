-- 0057_case_saved
-- Saved case figures, step 2 (plan 054): what the cases list reads.
--
-- A first try, one view that took saved rows where usable and asked
-- case_overview for the rest, was measured and dropped: the database prepared
-- the whole of case_overview on every read even when it used none of it
-- (35 ms of a 65 ms read locally), which is most of what this plan removes.
--
-- So the fast path never names case_overview:
--   * `case_saved`: `cases` + `case_figures`, the columns of case_overview in
--     the same order. Two plain tables.
--   * `case_figures_settle()`: called by a screen before it reads. It works
--     out, there and then, the caller's cases that wait (a few, right after
--     someone saved) and answers true: read `case_saved`. If too many wait
--     (after an import, just after midnight) or the job holds some, it
--     answers false: read `case_overview`, as before this plan.

create view public.case_saved
with (security_invoker = true) as
select c.id, c.finance_system, c.invoice_id, c.case_ref, c.quotation_id, c.invoice_date, c.client_id,
       c.client_name, c.igouna_unit_id, c.unit_code, c.sector, c.unit_type, c.service,
       c.subtotal_currency, c.vat_currency, c.total_currency, c.rate, c.discount,
       c.amount_before_vat_egp, c.total_incl_vat_egp, c.agreement_subtotal_egp, c.agreement_total_egp,
       c.igouna_completion_ratio, c.igouna_completion_date, c.in_igouna_report,
       c.placeholder_invoice_number, c.stream, c.category, c.fee_type, c.record_class, c.status,
       c.sheet_status, c.scope_of_work, c.zone, c.invoice_paid_on, c.actual_start,
       c.contractual_duration_days, c.duration_days, c.revised_finish, c.contractual_revised_finish,
       c.actual_finish, c.ew_expected_finish, c.client_email, c.handover_email_status, c.hold_reason,
       c.action_required, c.notes, c.overridden_fields, c.value_changed_flag, c.first_batch_id,
       c.last_batch_id, c.created_at, c.updated_at, c.planned_start_set, c.planned_finish_set,
       c.bd_product_group, f.poc_current, f.poc_previous, f.poc_week_start, f.poc_entered_at,
       f.agreement_value_egp, f.agreement_count, f.contractor, f.contractor_serials, f.pm_names,
       f.pm_ids, f.backlog_egp, f.schedule_duration_days, f.planned_start, f.planned_finish,
       f.contract_finish, f.max_planned, f.max_contractual, f.target_today, f.pm_target_today,
       f.delayed_days, f.contractual_index, f.project_index, f.open_agreement_days, f.project_weight,
       f.updates_by, f.bd_group, f.bd_window_start, f.bd_window_end, f.bd_target_today, f.bd_status,
       f.schedule_status, c.is_legacy
from public.cases c
left join public.case_figures f on f.case_id = c.id;

-- True = every case the caller can read has figures worked out today, so
-- `case_saved` shows what `case_overview` would.
create function public.case_figures_settle(p_most integer default 60)
returns boolean
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_today date := schedule_today();
  v_all boolean := sees_all_cases();
  v_waiting uuid[];
  v_held uuid[];
begin
  if auth.uid() is null then return false; end if;
  -- the caller's cases that wait (one more than we are willing to work out)
  select array_agg(case_id) into v_waiting
  from (select f.case_id from case_figures f
        where (f.stale or f.worked_day is distinct from v_today)
          and (v_all or f.case_id in (select my_case_ids()))
        limit greatest(p_most, 0) + 1) w;
  if v_waiting is null then return true; end if;
  if cardinality(v_waiting) > greatest(p_most, 0) then return false; end if;
  -- take them, unless the job (or another reader) is on them right now
  select array_agg(case_id) into v_held
  from (select f.case_id from case_figures f
        where f.case_id = any (v_waiting)
        order by f.case_id for update skip locked) h;
  if v_held is null or cardinality(v_held) < cardinality(v_waiting) then return false; end if;
  perform case_figures_refresh(v_held);
  return true;
end
$$;
revoke execute on function public.case_figures_settle(integer) from public, anon;
grant execute on function public.case_figures_settle(integer) to authenticated;

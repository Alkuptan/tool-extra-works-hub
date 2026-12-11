-- 0060_dashboard_saved
-- Saved case figures, step 5 (plan 054): the Dashboard.
--
-- `dashboard()` and `dashboard_cases()` (0055) take every case from the view
-- `dashboard_case_rows`, which is case_overview plus the Dashboard's own
-- columns. Below is the same view over `case_saved`, and a twin of each
-- function that reads it. The screen calls the twin only after
-- `case_figures_settle()` answered true, the original otherwise, as the lists
-- do (DECISIONS 0066).
--
-- The twins are not written out a second time: `dashboard_make_saved()` makes
-- them from the originals' own text, changing the two names and nothing else,
-- so the two cannot drift apart by hand. A later migration that changes
-- `dashboard` or `dashboard_cases` must call it again as its last line;
-- `dashboard.test.sql` fails when a twin is not its original.

create view public.dashboard_case_rows_saved
with (security_invoker = true) as
select
  c.id, c.finance_system, c.invoice_id, c.case_ref, c.quotation_id, c.invoice_date, c.client_id,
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
  c.bd_product_group, c.poc_current, c.poc_previous, c.poc_week_start, c.poc_entered_at,
  c.agreement_value_egp, c.agreement_count, c.contractor, c.contractor_serials, c.pm_names,
  c.pm_ids, c.backlog_egp, c.schedule_duration_days, c.planned_start, c.planned_finish,
  c.contract_finish, c.max_planned, c.max_contractual, c.target_today, c.pm_target_today,
  c.delayed_days, c.contractual_index, c.project_index, c.open_agreement_days, c.project_weight,
  c.updates_by, c.bd_group, c.bd_window_start, c.bd_window_end, c.bd_target_today, c.bd_status,
  c.schedule_status,
  coalesce(nullif(btrim(c.zone), ''), nullif(btrim(c.sector), ''), 'Not set') as d_zone,
  coalesce(initcap(nullif(btrim(c.scope_of_work), '')),
           case when c.category = 'fees'::case_category then 'Fees' end, 'Not set') as d_product,
  coalesce(c.contractor, 'Pending agreement') as d_contractor,
  coalesce(c.pm_names, 'Unassigned') as d_pm,
  case when c.stream = 'before_delivery'::ew_stream then c.bd_status else c.contractual_index end as d_schedule,
  c.category = 'works'::case_category
    and (c.status <> all (array['void'::case_status, 'cancelled'::case_status])) as d_awardable,
  coalesce(c.agreement_value_egp, 0::numeric) > 0::numeric
    and coalesce(c.agreement_value_egp, 0::numeric) >= (0.10 * coalesce(c.amount_before_vat_egp, 0::numeric)) as d_awarded,
  case
    when c.status <> 'completed'::case_status then null::text
    when c.actual_finish is null or c.max_contractual is null then 'no_date'
    when c.actual_finish < (c.max_contractual - 14) then 'ahead'
    when c.actual_finish > (c.max_contractual + 14) then 'behind'
    else 'on_schedule'
  end as d_finished
from public.case_saved c;

comment on view public.dashboard_case_rows_saved is
  'dashboard_case_rows over case_saved. Read only after case_figures_settle() answered true (plan 054).';

-- The text of an original with the two names changed: what its twin must be.
create or replace function public.dashboard_saved_text(p_original regprocedure) returns text
language sql stable set search_path = public as $$
  select replace(
           replace(
             replace(pg_get_functiondef(p_original), 'FUNCTION public.dashboard_cases(', 'FUNCTION public.dashboard_cases_saved('),
             'FUNCTION public.dashboard(', 'FUNCTION public.dashboard_saved('),
           'dashboard_case_rows', 'dashboard_case_rows_saved')
$$;

create or replace function public.dashboard_make_saved() returns void
language plpgsql set search_path = public as $$
begin
  execute public.dashboard_saved_text(
    'public.dashboard(ew_stream, integer, integer, text, text, text, uuid, text, text)'::regprocedure);
  execute public.dashboard_saved_text(
    'public.dashboard_cases(ew_stream, integer, integer, text, text, text, uuid, text, text, integer, integer)'::regprocedure);
  revoke all on function public.dashboard_saved(ew_stream, integer, integer, text, text, text, uuid, text, text) from public, anon;
  revoke all on function public.dashboard_cases_saved(ew_stream, integer, integer, text, text, text, uuid, text, text, integer, integer) from public, anon;
  grant execute on function public.dashboard_saved(ew_stream, integer, integer, text, text, text, uuid, text, text) to authenticated, service_role;
  grant execute on function public.dashboard_cases_saved(ew_stream, integer, integer, text, text, text, uuid, text, text, integer, integer) to authenticated, service_role;
end $$;

-- only migrations make the twins
revoke all on function public.dashboard_make_saved() from public, anon, authenticated;
revoke all on function public.dashboard_saved_text(regprocedure) from public, anon, authenticated;

select public.dashboard_make_saved();

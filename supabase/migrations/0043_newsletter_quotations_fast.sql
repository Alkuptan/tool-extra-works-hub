-- The newsletter list timed out (57014) for anyone who sees many cases.
-- newsletter_quotations found each case's unit with
--   cross join lateral (select unit_id_for_code(c.unit_code) as unit_id) m
--   join units u on u.id = m.unit_id
-- The planner folds that into "u.id = unit_id_for_code(c.unit_code)" and, with
-- the read rule on units in the way, may test it for every case × every unit
-- (615 × 6,000 function calls = 3 s locally, past the 8 s limit on the cloud).
-- OFFSET 0 keeps the lookup as its own step: once per case, then the unit by
-- its key. Nothing else in the view changes.
create or replace view public.newsletter_quotations
with (security_invoker = true) as
 SELECT c.id,
    u.id AS unit_id,
    c.case_ref,
    c.finance_system,
    COALESCE(c.quotation_id::text, c.case_ref) AS quote_number,
    c.invoice_id::text AS invoice_number,
    COALESCE(c.total_incl_vat_egp, 0::numeric) AS invoice_value,
    COALESCE(c.scope_of_work, c.service, ''::text) AS scope_of_work,
    LEAST(GREATEST(COALESCE(o.poc_current, 0::numeric), 0::numeric), 1::numeric) AS progress,
    o.planned_start AS planned_start_date,
    o.max_contractual AS max_contractual_date,
        CASE
            WHEN c.status = 'completed'::case_status THEN 'Completed'::text
            WHEN COALESCE(o.poc_current, 0::numeric) >= 1::numeric THEN 'Completed'::text
            WHEN c.status = 'hold'::case_status THEN 'Hold'::text
            WHEN c.status = 'in_progress'::case_status THEN 'In Progress'::text
            ELSE 'Not Started'::text
        END AS project_status,
    c.status,
    c.notes,
    COALESCE(t.include, c.status <> 'completed'::case_status) AS include_in_newsletter,
    c.stream,
    c.zone,
    c.client_name,
    c.client_email,
    o.pm_names AS assigned_pm,
    o.bd_window_start,
    GREATEST(c.revised_finish, o.bd_window_end) AS bd_expected_finish,
    u.delivery_date AS contractual_delivery_date,
    o.bd_status,
    c.actual_finish,
    c.updated_at
   FROM cases c
     CROSS JOIN LATERAL ( SELECT unit_id_for_code(c.unit_code) AS unit_id OFFSET 0) m
     JOIN units u ON u.id = m.unit_id
     CROSS JOIN LATERAL ( SELECT o2.id,
            o2.finance_system,
            o2.invoice_id,
            o2.case_ref,
            o2.quotation_id,
            o2.invoice_date,
            o2.client_id,
            o2.client_name,
            o2.igouna_unit_id,
            o2.unit_code,
            o2.sector,
            o2.unit_type,
            o2.service,
            o2.subtotal_currency,
            o2.vat_currency,
            o2.total_currency,
            o2.rate,
            o2.discount,
            o2.amount_before_vat_egp,
            o2.total_incl_vat_egp,
            o2.agreement_subtotal_egp,
            o2.agreement_total_egp,
            o2.igouna_completion_ratio,
            o2.igouna_completion_date,
            o2.in_igouna_report,
            o2.placeholder_invoice_number,
            o2.stream,
            o2.category,
            o2.fee_type,
            o2.record_class,
            o2.status,
            o2.sheet_status,
            o2.scope_of_work,
            o2.zone,
            o2.invoice_paid_on,
            o2.actual_start,
            o2.contractual_duration_days,
            o2.duration_days,
            o2.revised_finish,
            o2.contractual_revised_finish,
            o2.actual_finish,
            o2.ew_expected_finish,
            o2.client_email,
            o2.handover_email_status,
            o2.hold_reason,
            o2.action_required,
            o2.notes,
            o2.overridden_fields,
            o2.value_changed_flag,
            o2.first_batch_id,
            o2.last_batch_id,
            o2.created_at,
            o2.updated_at,
            o2.planned_start_set,
            o2.planned_finish_set,
            o2.bd_product_group,
            o2.poc_current,
            o2.poc_previous,
            o2.poc_week_start,
            o2.poc_entered_at,
            o2.agreement_value_egp,
            o2.agreement_count,
            o2.contractor,
            o2.contractor_serials,
            o2.pm_names,
            o2.pm_ids,
            o2.backlog_egp,
            o2.schedule_duration_days,
            o2.planned_start,
            o2.planned_finish,
            o2.contract_finish,
            o2.max_planned,
            o2.max_contractual,
            o2.target_today,
            o2.pm_target_today,
            o2.delayed_days,
            o2.contractual_index,
            o2.project_index,
            o2.open_agreement_days,
            o2.project_weight,
            o2.updates_by,
            o2.bd_group,
            o2.bd_window_start,
            o2.bd_window_end,
            o2.bd_target_today,
            o2.bd_status,
            o2.schedule_status
           FROM case_overview o2
          WHERE o2.id = c.id
         OFFSET 0) o
     LEFT JOIN newsletter_case_ticks t ON t.case_id = c.id
  WHERE c.category = 'works'::case_category AND c.record_class = 'active'::record_class AND (c.status <> ALL (ARRAY['void'::case_status, 'cancelled'::case_status, 'fees'::case_status])) AND (c.status <> 'completed'::case_status OR c.actual_finish >= (CURRENT_DATE - 30));

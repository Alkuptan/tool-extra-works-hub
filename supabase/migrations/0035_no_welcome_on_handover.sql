-- 0035_no_welcome_on_handover
-- A welcome email is for a client whose case gets its FIRST project manager.
-- A case handed over from one PM to another (it has an earlier PM on its
-- history) is not owed a welcome email: the client was already welcomed, or
-- the hand-over is the team's own business. Asked by the owner 2026-12-04,
-- after 89 open cases were handed over to follow the planning sheets.
-- case_email_status exactly as in 0019, with that one condition added to the
-- "welcome email due" rule. Sent welcome emails still show as sent.
create or replace view public.case_email_status
with (security_invoker = true) as
 WITH tracked AS (
         SELECT (app_settings.value #>> '{}'::text[])::date AS since
           FROM app_settings
          WHERE app_settings.key = 'emails_tracked_from'::text
        ), reached AS (
         SELECT p.case_id,
            (min(p.entered_at) AT TIME ZONE 'Africa/Cairo'::text)::date AS reached_on
           FROM poc_updates p
          WHERE p.poc >= 1::numeric
          GROUP BY p.case_id
        ), cur AS (
         SELECT a.case_id,
            max(a.from_date) AS assigned_on
           FROM assignments a
          WHERE a.to_date IS NULL AND a.assignment_type = 'current'::assignment_type
          GROUP BY a.case_id
        ), base AS (
         SELECT c.id AS case_id,
            c.case_ref,
            c.unit_code,
            c.client_name,
            c.client_email,
            c.status,
            c.stream,
            COALESCE(c.scope_of_work, c.service) AS scope,
            c.quotation_id,
            c.pm_names,
            c.pm_ids,
            c.poc_current,
            cur.assigned_on,
            r.reached_on
           FROM ( SELECT c0.id,
                    c0.finance_system,
                    c0.invoice_id,
                    c0.case_ref,
                    c0.quotation_id,
                    c0.invoice_date,
                    c0.client_id,
                    c0.client_name,
                    c0.igouna_unit_id,
                    c0.unit_code,
                    c0.sector,
                    c0.unit_type,
                    c0.service,
                    c0.subtotal_currency,
                    c0.vat_currency,
                    c0.total_currency,
                    c0.rate,
                    c0.discount,
                    c0.amount_before_vat_egp,
                    c0.total_incl_vat_egp,
                    c0.agreement_subtotal_egp,
                    c0.agreement_total_egp,
                    c0.igouna_completion_ratio,
                    c0.igouna_completion_date,
                    c0.in_igouna_report,
                    c0.placeholder_invoice_number,
                    c0.stream,
                    c0.category,
                    c0.fee_type,
                    c0.record_class,
                    c0.status,
                    c0.sheet_status,
                    c0.scope_of_work,
                    c0.zone,
                    c0.invoice_paid_on,
                    c0.actual_start,
                    c0.contractual_duration_days,
                    c0.duration_days,
                    c0.revised_finish,
                    c0.contractual_revised_finish,
                    c0.actual_finish,
                    c0.ew_expected_finish,
                    c0.client_email,
                    c0.handover_email_status,
                    c0.hold_reason,
                    c0.action_required,
                    c0.notes,
                    c0.overridden_fields,
                    c0.value_changed_flag,
                    c0.first_batch_id,
                    c0.last_batch_id,
                    c0.created_at,
                    c0.updated_at,
                    c0.planned_start_set,
                    c0.planned_finish_set,
                    c0.bd_product_group,
                    c0.dlp_end,
                    cp.pm_names,
                    cp.pm_ids,
                    lp.poc AS poc_current
                   FROM cases c0
                     LEFT JOIN case_current_pms cp ON cp.case_id = c0.id
                     LEFT JOIN LATERAL ( SELECT p.poc
                           FROM poc_updates p
                          WHERE p.case_id = c0.id
                          ORDER BY p.entered_at DESC
                         LIMIT 1) lp ON true) c
             LEFT JOIN cur ON cur.case_id = c.id
             LEFT JOIN reached r ON r.case_id = c.id
          WHERE c.category = 'works'::case_category AND c.record_class <> 'historic'::record_class
        )
 SELECT b.case_id,
    b.case_ref,
    b.unit_code,
    b.client_name,
    b.client_email,
    b.status,
    b.stream,
    b.scope,
    b.quotation_id,
    b.pm_names,
    b.pm_ids,
    b.poc_current,
    b.assigned_on,
    b.reached_on,
    k.kind,
    s.id AS email_id,
    s.sent_on,
    s.marked_by,
        CASE
            WHEN s.id IS NOT NULL THEN 'sent'::text
            ELSE 'due'::text
        END AS email_state,
        CASE
            WHEN s.id IS NULL THEN schedule_today() -
            CASE k.kind
                WHEN 'welcome'::text THEN b.assigned_on
                ELSE b.reached_on
            END
            ELSE NULL::integer
        END AS days_waiting
   FROM base b
     CROSS JOIN ( VALUES ('welcome'::text), ('handover'::text)) k(kind)
     LEFT JOIN LATERAL ( SELECT e.id,
            e.sent_on,
            e.marked_by
           FROM client_emails e
          WHERE e.kind = k.kind AND e.undone_at IS NULL AND (b.case_id = ANY (e.case_ids))
          ORDER BY e.marked_at DESC
         LIMIT 1) s ON true
  WHERE s.id IS NOT NULL OR k.kind = 'welcome'::text AND b.status = 'not_started'::case_status AND b.assigned_on IS NOT NULL AND b.assigned_on >= (( SELECT tracked.since
           FROM tracked)) AND NOT (EXISTS ( SELECT 1
           FROM assignments p
          WHERE p.case_id = b.case_id AND p.assignment_type = 'previous'::assignment_type)) OR k.kind = 'handover'::text AND COALESCE(b.poc_current, 0::numeric) >= 1::numeric AND (b.status = ANY (ARRAY['in_progress'::case_status, 'not_started'::case_status]));

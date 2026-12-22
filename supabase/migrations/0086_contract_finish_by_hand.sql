-- The admin sets a case's Contract finish by hand (owner, 2026-12-22), like
-- the planned finish: cases.contract_finish_set replaces the worked-out date
-- (planned start + contractual days After Delivery, the unit's delivery date
-- Before Delivery) until it is cleared. For a Before Delivery case the window
-- (start by group, end 30 days before) is measured to it too. case_overview
-- and case_saved again, each with the new column last; the two functions that
-- list the fields an admin types / reverts, with the new field.
alter table public.cases add column contract_finish_set date;

create or replace view public.case_overview with (security_invoker = true) as
 WITH base AS (
         SELECT c.*::cases AS cr,
            c.id AS case_id,
            c.status,
            c.stream,
            c.category,
            c.fee_type,
            c.scope_of_work,
            c.invoice_paid_on,
            c.actual_start,
            c.revised_finish,
            c.contractual_revised_finish,
            c.planned_start_set,
            c.planned_finish_set,
            c.amount_before_vat_egp,
            c.contractual_duration_days AS cd,
            c.duration_days,
            lp.poc_current,
            lp.poc_week_start,
            lp.poc_entered_at,
            pp.poc_previous,
            ag.agreement_value_egp,
            ag.agreement_count,
            tc.contractor,
            tc.contractor_serials,
            cp.pm_names,
            cp.pm_ids,
            ((u.id IS NOT NULL) AND (NOT u.is_legacy_unit)) AS unit_found,
            u.delivery_date,
            u.handover_date,
            u.readiness_date,
            c.bd_product_group,
            fp.first_progress_week,
            (lower(COALESCE(u.status, ''::text)) = ANY (ARRAY['handover'::text, 'ho to client'::text, 'handed-over'::text, 'handedover'::text])) AS handed,
            COALESCE(lp.poc_current, (0)::numeric) AS poc,
            (ag.agreement_count IS NOT NULL) AS has_agreement,
            COALESCE(ag.agreement_value_egp, (0)::numeric) AS agreement_value,
            ap.max_period,
            (ov.unit_code IS NOT NULL) AS unit_over_1m,
                CASE lower(COALESCE(c.scope_of_work, ''::text))
                    WHEN 'outdoor room'::text THEN 60
                    WHEN 'unit extension'::text THEN 70
                    WHEN 'roof room'::text THEN 70
                    WHEN 'landscape works'::text THEN 70
                    WHEN 'swimming pool'::text THEN 80
                    WHEN 'sog'::text THEN 15
                    WHEN 'shutters'::text THEN 25
                    WHEN 'jetty'::text THEN 25
                    WHEN 'arch. modifications'::text THEN 80
                    ELSE 0
                END AS scope_days,
            schedule_today() AS today,
            lk.link_start,
            lk.link_finish
           FROM (((((((((((cases c
             LEFT JOIN units u ON ((u.unit_code = c.unit_code)))
             LEFT JOIN case_links cl ON ((cl.case_id = c.id)))
             LEFT JOIN LATERAL case_link_dates(cl.predecessor_id, cl.relation, cl.lag_days) lk(link_start, link_finish) ON (true))
             LEFT JOIN LATERAL ( SELECT p.poc AS poc_current,
                    p.week_start AS poc_week_start,
                    p.entered_at AS poc_entered_at
                   FROM poc_updates p
                  WHERE (p.case_id = c.id)
                  ORDER BY p.entered_at DESC
                 LIMIT 1) lp ON (true))
             LEFT JOIN LATERAL ( SELECT p.poc AS poc_previous
                   FROM poc_updates p
                  WHERE (p.case_id = c.id)
                  ORDER BY p.entered_at DESC
                 OFFSET 1
                 LIMIT 1) pp ON (true))
             LEFT JOIN LATERAL ( SELECT sum((a.total * COALESCE(a.rate, (1)::numeric))) AS agreement_value_egp,
                    NULLIF(count(*), 0) AS agreement_count
                   FROM agreements a
                  WHERE (a.case_id = c.id)) ag ON (true))
             LEFT JOIN LATERAL ( SELECT a.subcontractor AS contractor,
                    string_agg(a.subcontract_serial, ', '::text ORDER BY a.agreement_id) AS contractor_serials
                   FROM agreements a
                  WHERE (a.case_id = c.id)
                  GROUP BY a.subcontractor
                  ORDER BY (sum((a.total * COALESCE(a.rate, (1)::numeric)))) DESC NULLS LAST, a.subcontractor
                 LIMIT 1) tc ON (true))
             LEFT JOIN LATERAL ( SELECT string_agg(pm.name, ' / '::text ORDER BY a.assignment_type, pm.name) AS pm_names,
                    array_agg(pm.id) AS pm_ids
                   FROM (assignments a
                     JOIN project_managers pm ON ((pm.id = a.pm_id)))
                  WHERE ((a.case_id = c.id) AND (a.to_date IS NULL) AND (a.assignment_type = ANY (ARRAY['current'::assignment_type, 'shared'::assignment_type])))) cp ON (true))
             LEFT JOIN LATERAL ( SELECT max(COALESCE(a.period_days, 0)) AS max_period
                   FROM agreements a
                  WHERE ((a.finance_system = c.finance_system) AND (a.quotation_id = c.quotation_id))) ap ON (true))
             LEFT JOIN units_over_1m() ov(finance_system, unit_code) ON (((ov.finance_system = c.finance_system) AND (ov.unit_code = c.unit_code))))
             LEFT JOIN LATERAL ( SELECT min(p.week_start) AS first_progress_week
                   FROM poc_updates p
                  WHERE ((p.case_id = c.id) AND (p.poc > (0)::numeric))) fp ON (true))
        ), dates AS (
         SELECT b.cr,
            b.case_id,
            b.status,
            b.stream,
            b.category,
            b.fee_type,
            b.scope_of_work,
            b.invoice_paid_on,
            b.actual_start,
            b.revised_finish,
            b.contractual_revised_finish,
            b.planned_start_set,
            b.planned_finish_set,
            b.amount_before_vat_egp,
            b.cd,
            b.duration_days,
            b.poc_current,
            b.poc_week_start,
            b.poc_entered_at,
            b.poc_previous,
            b.agreement_value_egp,
            b.agreement_count,
            b.contractor,
            b.contractor_serials,
            b.pm_names,
            b.pm_ids,
            b.unit_found,
            b.delivery_date,
            b.handover_date,
            b.readiness_date,
            b.bd_product_group,
            b.first_progress_week,
            b.handed,
            b.poc,
            b.has_agreement,
            b.agreement_value,
            b.max_period,
            b.unit_over_1m,
            b.scope_days,
            b.today,
            COALESCE(
                CASE
                    WHEN (b.cd IS NOT NULL) THEN LEAST(b.cd,
                    CASE
                        WHEN (b.max_period > 0) THEN b.max_period
                        WHEN (b.scope_days > 0) THEN b.scope_days
                        ELSE GREATEST((b.cd - 30), 30)
                    END)
                    ELSE NULL::integer
                END, b.duration_days, b.cd) AS duration,
            b.link_start,
            b.link_finish,
                CASE
                    WHEN (b.planned_start_set IS NOT NULL) THEN b.planned_start_set
                    WHEN (b.link_start IS NOT NULL) THEN b.link_start
                    WHEN (b.link_finish IS NOT NULL) THEN (b.link_finish - case_duration_days(b.cd, b.max_period, b.scope_days, b.duration_days))
                    WHEN (NOT b.unit_found) THEN (b.invoice_paid_on + 30)
                    WHEN (b.stream = 'before_delivery'::ew_stream) THEN
                    CASE
                        WHEN b.handed THEN NULL::date
                        ELSE GREATEST((b.invoice_paid_on + 30), ((b.delivery_date - '6 mons'::interval))::date)
                    END
                    WHEN (b.stream = 'after_delivery'::ew_stream) THEN
                    CASE
                        WHEN b.handed THEN
                        CASE
                            WHEN (b.handover_date IS NULL) THEN (b.invoice_paid_on + 30)
                            ELSE GREATEST((b.invoice_paid_on + 30), (b.handover_date + 30))
                        END
                        WHEN ((b.handover_date IS NULL) OR (b.today > b.handover_date)) THEN (b.today + 30)
                        ELSE (b.handover_date + 30)
                    END
                    ELSE NULL::date
                END AS planned_start
           FROM base b
        ), finishes AS (
         SELECT d_1.cr,
            d_1.case_id,
            d_1.status,
            d_1.stream,
            d_1.category,
            d_1.fee_type,
            d_1.scope_of_work,
            d_1.invoice_paid_on,
            d_1.actual_start,
            d_1.revised_finish,
            d_1.contractual_revised_finish,
            d_1.planned_start_set,
            d_1.planned_finish_set,
            d_1.amount_before_vat_egp,
            d_1.cd,
            d_1.duration_days,
            d_1.poc_current,
            d_1.poc_week_start,
            d_1.poc_entered_at,
            d_1.poc_previous,
            d_1.agreement_value_egp,
            d_1.agreement_count,
            d_1.contractor,
            d_1.contractor_serials,
            d_1.pm_names,
            d_1.pm_ids,
            d_1.unit_found,
            d_1.delivery_date,
            d_1.handover_date,
            d_1.readiness_date,
            d_1.bd_product_group,
            d_1.first_progress_week,
            d_1.handed,
            d_1.poc,
            d_1.has_agreement,
            d_1.agreement_value,
            d_1.max_period,
            d_1.unit_over_1m,
            d_1.scope_days,
            d_1.today,
            d_1.duration,
            d_1.planned_start,
            d_1.link_start,
            d_1.link_finish,
                COALESCE((d_1.cr).contract_finish_set,
                CASE
                    WHEN (d_1.stream = 'after_delivery'::ew_stream) THEN (d_1.planned_start + d_1.cd)
                    ELSE d_1.delivery_date
                END) AS contract_finish
           FROM dates d_1
        ), planned AS (
         SELECT f.cr,
            f.case_id,
            f.status,
            f.stream,
            f.category,
            f.fee_type,
            f.scope_of_work,
            f.invoice_paid_on,
            f.actual_start,
            f.revised_finish,
            f.contractual_revised_finish,
            f.planned_start_set,
            f.planned_finish_set,
            f.amount_before_vat_egp,
            f.cd,
            f.duration_days,
            f.poc_current,
            f.poc_week_start,
            f.poc_entered_at,
            f.poc_previous,
            f.agreement_value_egp,
            f.agreement_count,
            f.contractor,
            f.contractor_serials,
            f.pm_names,
            f.pm_ids,
            f.unit_found,
            f.delivery_date,
            f.handover_date,
            f.readiness_date,
            f.bd_product_group,
            f.first_progress_week,
            f.handed,
            f.poc,
            f.has_agreement,
            f.agreement_value,
            f.max_period,
            f.unit_over_1m,
            f.scope_days,
            f.today,
            f.duration,
            f.planned_start,
            f.contract_finish,
                CASE
                    WHEN (f.planned_finish_set IS NOT NULL) THEN f.planned_finish_set
                    WHEN (f.link_finish IS NOT NULL) THEN f.link_finish
                    WHEN ((f.link_start IS NOT NULL) AND (f.planned_start_set IS NULL)) THEN (f.planned_start + f.duration)
                    WHEN (f.stream = 'before_delivery'::ew_stream) THEN (f.contract_finish - 30)
                    ELSE (f.planned_start + f.duration)
                END AS planned_finish,
                CASE
                    WHEN (f.actual_start > (f.planned_start + 30)) THEN f.actual_start
                    ELSE f.planned_start
                END AS line_start
           FROM finishes f
        ), maxes AS (
         SELECT p.cr,
            p.case_id,
            p.status,
            p.stream,
            p.category,
            p.fee_type,
            p.scope_of_work,
            p.invoice_paid_on,
            p.actual_start,
            p.revised_finish,
            p.contractual_revised_finish,
            p.planned_start_set,
            p.planned_finish_set,
            p.amount_before_vat_egp,
            p.cd,
            p.duration_days,
            p.poc_current,
            p.poc_week_start,
            p.poc_entered_at,
            p.poc_previous,
            p.agreement_value_egp,
            p.agreement_count,
            p.contractor,
            p.contractor_serials,
            p.pm_names,
            p.pm_ids,
            p.unit_found,
            p.delivery_date,
            p.handover_date,
            p.readiness_date,
            p.bd_product_group,
            p.first_progress_week,
            p.handed,
            p.poc,
            p.has_agreement,
            p.agreement_value,
            p.max_period,
            p.unit_over_1m,
            p.scope_days,
            p.today,
            p.duration,
            p.planned_start,
            p.contract_finish,
            p.planned_finish,
            p.line_start,
            GREATEST(p.revised_finish, p.planned_finish) AS max_planned,
            GREATEST(p.contractual_revised_finish, p.contract_finish) AS max_contractual
           FROM planned p
        ), targets AS (
         SELECT m.cr,
            m.case_id,
            m.status,
            m.stream,
            m.category,
            m.fee_type,
            m.scope_of_work,
            m.invoice_paid_on,
            m.actual_start,
            m.revised_finish,
            m.contractual_revised_finish,
            m.planned_start_set,
            m.planned_finish_set,
            m.amount_before_vat_egp,
            m.cd,
            m.duration_days,
            m.poc_current,
            m.poc_week_start,
            m.poc_entered_at,
            m.poc_previous,
            m.agreement_value_egp,
            m.agreement_count,
            m.contractor,
            m.contractor_serials,
            m.pm_names,
            m.pm_ids,
            m.unit_found,
            m.delivery_date,
            m.handover_date,
            m.readiness_date,
            m.bd_product_group,
            m.first_progress_week,
            m.handed,
            m.poc,
            m.has_agreement,
            m.agreement_value,
            m.max_period,
            m.unit_over_1m,
            m.scope_days,
            m.today,
            m.duration,
            m.planned_start,
            m.contract_finish,
            m.planned_finish,
            m.line_start,
            m.max_planned,
            m.max_contractual,
                CASE
                    WHEN (m.status = ANY (ARRAY['not_started'::case_status, 'unassigned'::case_status, 'cancelled'::case_status])) THEN (0)::numeric
                    WHEN ((m.max_planned IS NULL) OR (m.line_start IS NULL)) THEN NULL::numeric
                    WHEN (m.today >= m.max_planned) THEN (1)::numeric
                    WHEN ((m.max_planned - m.line_start) <= 0) THEN (1)::numeric
                    ELSE GREATEST((0)::numeric, LEAST((1)::numeric, (((m.today - m.line_start))::numeric / ((m.max_planned - m.line_start))::numeric)))
                END AS pm_target_today,
                CASE
                    WHEN (m.status = ANY (ARRAY['not_started'::case_status, 'unassigned'::case_status, 'cancelled'::case_status])) THEN (0)::numeric
                    WHEN ((m.max_contractual IS NULL) OR (m.line_start IS NULL)) THEN NULL::numeric
                    WHEN (m.today >= m.max_contractual) THEN (1)::numeric
                    WHEN (m.max_contractual <= m.line_start) THEN (1)::numeric
                    ELSE GREATEST((0)::numeric, LEAST((1)::numeric, (((m.today - m.line_start))::numeric / ((m.max_contractual - m.line_start))::numeric)))
                END AS target_today
           FROM maxes m
        ), delays AS (
         SELECT t.cr,
            t.case_id,
            t.status,
            t.stream,
            t.category,
            t.fee_type,
            t.scope_of_work,
            t.invoice_paid_on,
            t.actual_start,
            t.revised_finish,
            t.contractual_revised_finish,
            t.planned_start_set,
            t.planned_finish_set,
            t.amount_before_vat_egp,
            t.cd,
            t.duration_days,
            t.poc_current,
            t.poc_week_start,
            t.poc_entered_at,
            t.poc_previous,
            t.agreement_value_egp,
            t.agreement_count,
            t.contractor,
            t.contractor_serials,
            t.pm_names,
            t.pm_ids,
            t.unit_found,
            t.delivery_date,
            t.handover_date,
            t.readiness_date,
            t.bd_product_group,
            t.first_progress_week,
            t.handed,
            t.poc,
            t.has_agreement,
            t.agreement_value,
            t.max_period,
            t.unit_over_1m,
            t.scope_days,
            t.today,
            t.duration,
            t.planned_start,
            t.contract_finish,
            t.planned_finish,
            t.line_start,
            t.max_planned,
            t.max_contractual,
            t.pm_target_today,
            t.target_today,
                CASE
                    WHEN (t.status = ANY (ARRAY['completed'::case_status, 'hold'::case_status])) THEN (0)::numeric
                    WHEN (t.revised_finish IS NOT NULL) THEN
                    CASE
                        WHEN (t.today > t.revised_finish) THEN ((t.today - t.revised_finish))::numeric
                        WHEN (t.planned_finish IS NULL) THEN (0)::numeric
                        ELSE GREATEST(((t.pm_target_today - t.poc) * (t.duration)::numeric), (0)::numeric)
                    END
                    WHEN (t.planned_finish IS NULL) THEN NULL::numeric
                    WHEN (t.today > t.planned_finish) THEN ((t.today - t.planned_finish))::numeric
                    ELSE GREATEST(((t.pm_target_today - t.poc) * (t.duration)::numeric), (0)::numeric)
                END AS delayed_days
           FROM targets t
        ), bd_window AS (
         SELECT d_1.cr,
            d_1.case_id,
            d_1.status,
            d_1.stream,
            d_1.category,
            d_1.fee_type,
            d_1.scope_of_work,
            d_1.invoice_paid_on,
            d_1.actual_start,
            d_1.revised_finish,
            d_1.contractual_revised_finish,
            d_1.planned_start_set,
            d_1.planned_finish_set,
            d_1.amount_before_vat_egp,
            d_1.cd,
            d_1.duration_days,
            d_1.poc_current,
            d_1.poc_week_start,
            d_1.poc_entered_at,
            d_1.poc_previous,
            d_1.agreement_value_egp,
            d_1.agreement_count,
            d_1.contractor,
            d_1.contractor_serials,
            d_1.pm_names,
            d_1.pm_ids,
            d_1.unit_found,
            d_1.delivery_date,
            d_1.handover_date,
            d_1.readiness_date,
            d_1.bd_product_group,
            d_1.first_progress_week,
            d_1.handed,
            d_1.poc,
            d_1.has_agreement,
            d_1.agreement_value,
            d_1.max_period,
            d_1.unit_over_1m,
            d_1.scope_days,
            d_1.today,
            d_1.duration,
            d_1.planned_start,
            d_1.contract_finish,
            d_1.planned_finish,
            d_1.line_start,
            d_1.max_planned,
            d_1.max_contractual,
            d_1.pm_target_today,
            d_1.target_today,
            d_1.delayed_days,
                CASE
                    WHEN ((d_1.stream = 'before_delivery'::ew_stream) AND (d_1.category = 'works'::case_category)) THEN COALESCE(d_1.bd_product_group, bd_group_for_scope(d_1.scope_of_work))
                    ELSE NULL::text
                END AS bd_group
           FROM delays d_1
        ), bd_dates AS (
         SELECT w.cr,
            w.case_id,
            w.status,
            w.stream,
            w.category,
            w.fee_type,
            w.scope_of_work,
            w.invoice_paid_on,
            w.actual_start,
            w.revised_finish,
            w.contractual_revised_finish,
            w.planned_start_set,
            w.planned_finish_set,
            w.amount_before_vat_egp,
            w.cd,
            w.duration_days,
            w.poc_current,
            w.poc_week_start,
            w.poc_entered_at,
            w.poc_previous,
            w.agreement_value_egp,
            w.agreement_count,
            w.contractor,
            w.contractor_serials,
            w.pm_names,
            w.pm_ids,
            w.unit_found,
            w.delivery_date,
            w.handover_date,
            w.readiness_date,
            w.bd_product_group,
            w.first_progress_week,
            w.handed,
            w.poc,
            w.has_agreement,
            w.agreement_value,
            w.max_period,
            w.unit_over_1m,
            w.scope_days,
            w.today,
            w.duration,
            w.planned_start,
            w.contract_finish,
            w.planned_finish,
            w.line_start,
            w.max_planned,
            w.max_contractual,
            w.pm_target_today,
            w.target_today,
            w.delayed_days,
            w.bd_group,
                CASE
                    WHEN ((w.bd_group IS NOT NULL) AND (COALESCE((w.cr).contract_finish_set, w.delivery_date) IS NOT NULL)) THEN COALESCE(w.actual_start, w.first_progress_week, ((COALESCE((w.cr).contract_finish_set, w.delivery_date) -
                    CASE w.bd_group
                        WHEN 'built_form'::text THEN '1 year 3 mons'::interval
                        ELSE '6 mons'::interval
                    END))::date)
                    ELSE NULL::date
                END AS bd_window_start,
                CASE
                    WHEN (w.bd_group IS NOT NULL) THEN (COALESCE((w.cr).contract_finish_set, w.delivery_date) - 30)
                    ELSE NULL::date
                END AS bd_window_end
           FROM bd_window w
        ), bd_target AS (
         SELECT b.cr,
            b.case_id,
            b.status,
            b.stream,
            b.category,
            b.fee_type,
            b.scope_of_work,
            b.invoice_paid_on,
            b.actual_start,
            b.revised_finish,
            b.contractual_revised_finish,
            b.planned_start_set,
            b.planned_finish_set,
            b.amount_before_vat_egp,
            b.cd,
            b.duration_days,
            b.poc_current,
            b.poc_week_start,
            b.poc_entered_at,
            b.poc_previous,
            b.agreement_value_egp,
            b.agreement_count,
            b.contractor,
            b.contractor_serials,
            b.pm_names,
            b.pm_ids,
            b.unit_found,
            b.delivery_date,
            b.handover_date,
            b.readiness_date,
            b.bd_product_group,
            b.first_progress_week,
            b.handed,
            b.poc,
            b.has_agreement,
            b.agreement_value,
            b.max_period,
            b.unit_over_1m,
            b.scope_days,
            b.today,
            b.duration,
            b.planned_start,
            b.contract_finish,
            b.planned_finish,
            b.line_start,
            b.max_planned,
            b.max_contractual,
            b.pm_target_today,
            b.target_today,
            b.delayed_days,
            b.bd_group,
            b.bd_window_start,
            b.bd_window_end,
                CASE
                    WHEN ((b.bd_window_start IS NULL) OR (b.bd_window_end IS NULL)) THEN NULL::numeric
                    WHEN (b.bd_window_end <= b.bd_window_start) THEN (
                    CASE
                        WHEN (b.today >= b.bd_window_end) THEN 1
                        ELSE 0
                    END)::numeric
                    ELSE GREATEST((0)::numeric, LEAST((1)::numeric, (((b.today - b.bd_window_start))::numeric / ((b.bd_window_end - b.bd_window_start))::numeric)))
                END AS bd_target_today
           FROM bd_dates b
        )
 SELECT (cr).id AS id,
    (cr).finance_system AS finance_system,
    (cr).invoice_id AS invoice_id,
    (cr).case_ref AS case_ref,
    (cr).quotation_id AS quotation_id,
    (cr).invoice_date AS invoice_date,
    (cr).client_id AS client_id,
    (cr).client_name AS client_name,
    (cr).igouna_unit_id AS igouna_unit_id,
    (cr).unit_code AS unit_code,
    (cr).sector AS sector,
    (cr).unit_type AS unit_type,
    (cr).service AS service,
    (cr).subtotal_currency AS subtotal_currency,
    (cr).vat_currency AS vat_currency,
    (cr).total_currency AS total_currency,
    (cr).rate AS rate,
    (cr).discount AS discount,
    (cr).amount_before_vat_egp AS amount_before_vat_egp,
    (cr).total_incl_vat_egp AS total_incl_vat_egp,
    (cr).agreement_subtotal_egp AS agreement_subtotal_egp,
    (cr).agreement_total_egp AS agreement_total_egp,
    (cr).igouna_completion_ratio AS igouna_completion_ratio,
    (cr).igouna_completion_date AS igouna_completion_date,
    (cr).in_igouna_report AS in_igouna_report,
    (cr).placeholder_invoice_number AS placeholder_invoice_number,
    (cr).stream AS stream,
    (cr).category AS category,
    (cr).fee_type AS fee_type,
    (cr).record_class AS record_class,
    (cr).status AS status,
    (cr).sheet_status AS sheet_status,
    (cr).scope_of_work AS scope_of_work,
    (cr).zone AS zone,
    (cr).invoice_paid_on AS invoice_paid_on,
    (cr).actual_start AS actual_start,
    (cr).contractual_duration_days AS contractual_duration_days,
    (cr).duration_days AS duration_days,
    (cr).revised_finish AS revised_finish,
    (cr).contractual_revised_finish AS contractual_revised_finish,
    (cr).actual_finish AS actual_finish,
    (cr).ew_expected_finish AS ew_expected_finish,
    (cr).client_email AS client_email,
    (cr).handover_email_status AS handover_email_status,
    (cr).hold_reason AS hold_reason,
    (cr).action_required AS action_required,
    (cr).notes AS notes,
    (cr).overridden_fields AS overridden_fields,
    (cr).value_changed_flag AS value_changed_flag,
    (cr).first_batch_id AS first_batch_id,
    (cr).last_batch_id AS last_batch_id,
    (cr).created_at AS created_at,
    (cr).updated_at AS updated_at,
    (cr).planned_start_set AS planned_start_set,
    (cr).planned_finish_set AS planned_finish_set,
    (cr).bd_product_group AS bd_product_group,
    poc_current,
    poc_previous,
    poc_week_start,
    poc_entered_at,
    agreement_value_egp,
    agreement_count,
    contractor,
    contractor_serials,
    pm_names,
    pm_ids,
        CASE
            WHEN ((category = 'works'::case_category) AND (amount_before_vat_egp IS NOT NULL)) THEN (((1)::numeric - COALESCE(poc_current, (0)::numeric)) * amount_before_vat_egp)
            ELSE NULL::numeric
        END AS backlog_egp,
    duration AS schedule_duration_days,
    planned_start,
    planned_finish,
    contract_finish,
    max_planned,
    max_contractual,
    target_today,
    pm_target_today,
    delayed_days,
    schedule_index(status, stream, category, scope_of_work, contractor, planned_start, today, target_today, poc, delayed_days, max_contractual, false) AS contractual_index,
    schedule_index(status, stream, category, scope_of_work, contractor, planned_start, today, pm_target_today, poc, delayed_days, max_planned, true) AS project_index,
        CASE
            WHEN ((category = 'works'::case_category) AND (NOT has_agreement) AND (invoice_paid_on IS NOT NULL)) THEN (working_days(invoice_paid_on, (today + 1)) - 1)
            ELSE NULL::integer
        END AS open_agreement_days,
        CASE
            WHEN (agreement_value < (100000)::numeric) THEN 1
            WHEN (agreement_value < (500000)::numeric) THEN 2
            WHEN (agreement_value < (1000000)::numeric) THEN 3
            ELSE 4
        END AS project_weight,
        CASE
            WHEN ((status = ANY (ARRAY['hold'::case_status, 'cancelled'::case_status, 'completed'::case_status, 'void'::case_status])) OR (fee_type = 'design'::fee_type) OR (lower(COALESCE(scope_of_work, ''::text)) = 'design fees'::text)) THEN 'No need'::text
            WHEN unit_over_1m THEN 'PC Team'::text
            ELSE pm_names
        END AS updates_by,
    bd_group,
    bd_window_start,
    bd_window_end,
    bd_target_today,
    bd_status(status, poc, bd_window_start, bd_window_end, bd_target_today, today, readiness_date, revised_finish) AS bd_status,
    COALESCE(schedule_index(status, stream, category, scope_of_work, contractor, planned_start, today, target_today, poc, delayed_days, max_contractual, false), bd_status(status, poc, bd_window_start, bd_window_end, bd_target_today, today, readiness_date, revised_finish)) AS schedule_status,
    (cr).is_legacy AS is_legacy,
    (cr).contract_finish_set AS contract_finish_set
   FROM bd_target d;

create or replace view public.case_saved with (security_invoker = true) as
 SELECT c.id,
    c.finance_system,
    c.invoice_id,
    c.case_ref,
    c.quotation_id,
    c.invoice_date,
    c.client_id,
    c.client_name,
    c.igouna_unit_id,
    c.unit_code,
    c.sector,
    c.unit_type,
    c.service,
    c.subtotal_currency,
    c.vat_currency,
    c.total_currency,
    c.rate,
    c.discount,
    c.amount_before_vat_egp,
    c.total_incl_vat_egp,
    c.agreement_subtotal_egp,
    c.agreement_total_egp,
    c.igouna_completion_ratio,
    c.igouna_completion_date,
    c.in_igouna_report,
    c.placeholder_invoice_number,
    c.stream,
    c.category,
    c.fee_type,
    c.record_class,
    c.status,
    c.sheet_status,
    c.scope_of_work,
    c.zone,
    c.invoice_paid_on,
    c.actual_start,
    c.contractual_duration_days,
    c.duration_days,
    c.revised_finish,
    c.contractual_revised_finish,
    c.actual_finish,
    c.ew_expected_finish,
    c.client_email,
    c.handover_email_status,
    c.hold_reason,
    c.action_required,
    c.notes,
    c.overridden_fields,
    c.value_changed_flag,
    c.first_batch_id,
    c.last_batch_id,
    c.created_at,
    c.updated_at,
    c.planned_start_set,
    c.planned_finish_set,
    c.bd_product_group,
    f.poc_current,
    f.poc_previous,
    f.poc_week_start,
    f.poc_entered_at,
    f.agreement_value_egp,
    f.agreement_count,
    f.contractor,
    f.contractor_serials,
    f.pm_names,
    f.pm_ids,
    f.backlog_egp,
    f.schedule_duration_days,
    f.planned_start,
    f.planned_finish,
    f.contract_finish,
    f.max_planned,
    f.max_contractual,
    f.target_today,
    f.pm_target_today,
    f.delayed_days,
    f.contractual_index,
    f.project_index,
    f.open_agreement_days,
    f.project_weight,
    f.updates_by,
    f.bd_group,
    f.bd_window_start,
    f.bd_window_end,
    f.bd_target_today,
    f.bd_status,
    f.schedule_status,
    c.is_legacy,
    c.contract_finish_set
   FROM (cases c
     LEFT JOIN case_figures f ON ((f.case_id = c.id)));

CREATE OR REPLACE FUNCTION public.admin_update_case_field(p_case_id uuid, p_field text, p_value text, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_old text;
  v_imported constant text[] := array[
    'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
    'client_name', 'unit_code', 'quotation_id', 'invoice_date', 'service', 'sector', 'unit_type'];
  v_typed constant text[] := array[
    'stream', 'category', 'fee_type', 'record_class', 'status', 'scope_of_work', 'zone',
    'invoice_paid_on', 'actual_start', 'contractual_duration_days', 'duration_days', 'revised_finish',
    'contractual_revised_finish', 'actual_finish', 'ew_expected_finish', 'client_email',
    'planned_start_set', 'planned_finish_set', 'bd_product_group', 'contract_finish_set'];
  v_type text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  if not (p_field = any (v_imported) or p_field = any (v_typed) or p_field = 'dry_cost_egp') then
    raise exception 'That field cannot be changed here.' using errcode = '23514';
  end if;
  p_value := nullif(btrim(coalesce(p_value, '')), '');

  if p_field = 'dry_cost_egp' then
    select dry_cost_egp::text into v_old from case_financials where case_id = p_case_id;
    insert into case_financials (case_id, dry_cost_egp, dry_cost_source)
    values (p_case_id, p_value::numeric, 'manual')
    on conflict (case_id) do update set dry_cost_egp = excluded.dry_cost_egp, dry_cost_source = 'manual';
    perform public.write_change('case_financials', p_case_id, p_field, v_old, p_value, p_note);
    return;
  end if;

  perform 1 from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  execute format('select %I::text from cases where id = $1', p_field) into v_old using p_case_id;
  if v_old is not distinct from p_value then return; end if;

  select format_type(a.atttypid, a.atttypmod) into v_type
  from pg_attribute a where a.attrelid = 'public.cases'::regclass and a.attname = p_field;

  -- category and fee type move together (table check: fees <=> fee_type set)
  if p_field = 'category' and p_value = 'works' then
    update cases set category = 'works', fee_type = null where id = p_case_id;
  elsif p_field = 'category' and p_value = 'fees' then
    update cases set category = 'fees', fee_type = coalesce(fee_type, public.guess_fee_type(service, scope_of_work), 'other'),
                     status = 'fees' where id = p_case_id;
  elsif p_field = 'fee_type' and p_value is not null then
    update cases set category = 'fees', fee_type = p_value::public.fee_type, status = 'fees' where id = p_case_id;
  else
    execute format('update cases set %I = $1::%s where id = $2', p_field, v_type) using p_value, p_case_id;
  end if;

  if p_field = any (v_imported) then
    update cases set overridden_fields = array(select distinct unnest(overridden_fields || p_field)),
                     value_changed_flag = false
    where id = p_case_id;
  end if;
  perform public.write_change('cases', p_case_id, p_field, v_old, p_value, p_note);
end
$function$;

CREATE OR REPLACE FUNCTION public.change_is_revertable(l change_log)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select (
       (l.table_name = 'cases' and l.field = any (array[
          'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
          'client_name', 'unit_code', 'quotation_id', 'invoice_date', 'service', 'sector', 'unit_type',
          'stream', 'record_class', 'status', 'scope_of_work', 'zone', 'invoice_paid_on', 'actual_start',
          'contractual_duration_days', 'duration_days', 'revised_finish', 'contractual_revised_finish',
          'actual_finish', 'ew_expected_finish', 'client_email', 'planned_start_set', 'planned_finish_set', 'contract_finish_set',
          'bd_product_group'])
        and not (l.field = 'status' and ('hold' in (l.old_value, l.new_value) or 'fees' in (l.old_value, l.new_value))))
       or (l.table_name = 'case_financials' and l.field = 'dry_cost_egp')
       or (l.table_name = 'units' and l.field = any (array[
          'project', 'built_up_area', 'grace_period', 'contract_date', 'delivery_date', 'readiness_date',
          'snag_start_date', 'handover_notice_date', 'handover_date', 'sales_status', 'pm_status', 'cr_status',
          'status', 'client_name', 'client_emails']))
       or (l.record_key is not null and l.field not in ('(added)', '(removed)') and l.table_name in (
             'teams', 'app_settings', 'monthly_finance', 'monthly_sales_targets', 'monthly_gross_profit',
             'mail_settings', 'email_templates', 'project_managers', 'holidays'))
     )
     and l.old_value is distinct from l.new_value
     and not exists (select 1 from change_log r where r.reverts = l.id)
$function$;

-- Sequence of works between two quotations of a unit, and Before Delivery
-- targets worked out from the planned finish (plan 032).

-- ---------------------------------------------------------------- the link
-- One row per case that follows another: "this case's dates follow that one".
--   FS  starts the day after the other finishes      SS  starts when the other starts
--   FF  finishes when the other finishes             SF  finishes when the other starts
-- plus a lag in days (negative = earlier). The dates are not stored: the case
-- list works them out each time it is read, so they move with the other case.
create table public.case_links (
  case_id uuid primary key references public.cases (id) on delete cascade,
  predecessor_id uuid not null references public.cases (id) on delete cascade,
  relation text not null check (relation in ('FS', 'SS', 'FF', 'SF')),
  lag_days integer not null default 0 check (lag_days between -365 and 730),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (case_id <> predecessor_id)
);
create index case_links_predecessor_idx on public.case_links (predecessor_id);
alter table public.case_links enable row level security;
-- read by whoever can see the case that follows; set only through
-- set_case_link below (admin, with a note); removed by an admin
create policy case_links_select on public.case_links
  for select using ((select public.sees_all_cases()) or public.holds_case(case_id));

-- The working duration, exactly as case_overview works it out.
create or replace function public.case_duration_days(p_cd integer, p_max_period integer, p_scope_days integer, p_duration_days integer)
returns integer language sql immutable as $$
  select coalesce(
    case when p_cd is not null then least(p_cd,
      case when p_max_period > 0 then p_max_period
           when p_scope_days > 0 then p_scope_days
           else greatest(p_cd - 30, 30) end) end,
    p_duration_days, p_cd)
$$;

-- Where a following case starts or finishes, from the case it follows. The
-- other case's dates are its own current ones: its actual start if it has
-- started, its actual finish if it has finished, otherwise its planned start
-- and its planned finish as revised (Max Planned), never the contractual one.
-- plpgsql and security definer on purpose: the case list calls this for the
-- other case, so it must not be folded into the list's own query, and the
-- answer must not depend on who is looking.
create or replace function public.case_link_dates(p_predecessor uuid, p_relation text, p_lag integer)
returns table (link_start date, link_finish date)
language plpgsql stable strict security definer set search_path = public as $$
declare
  v_start date;
  v_finish date;
begin
  select coalesce(o.actual_start, o.planned_start), coalesce(o.actual_finish, o.max_planned)
    into v_start, v_finish
  from case_overview o where o.id = p_predecessor;
  return query select
    case p_relation when 'FS' then v_finish + 1 + p_lag when 'SS' then v_start + p_lag end,
    case p_relation when 'FF' then v_finish + p_lag when 'SF' then v_start + p_lag end;
end $$;
revoke execute on function public.case_link_dates(uuid, text, integer) from public, anon;
grant execute on function public.case_link_dates(uuid, text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------- the case list
-- case_overview exactly as it stands, with the link in the planned dates: a
-- date set by hand still wins; then the link (no 30 days of mobilization are
-- added to it); then the rules as before.
create or replace view public.case_overview
with (security_invoker = true) as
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
            u.id IS NOT NULL AS unit_found,
            u.delivery_date,
            u.handover_date,
            u.readiness_date,
            c.bd_product_group,
            fp.first_progress_week,
            lower(COALESCE(u.status, ''::text)) = ANY (ARRAY['handover'::text, 'ho to client'::text, 'handed-over'::text, 'handedover'::text]) AS handed,
            COALESCE(lp.poc_current, 0::numeric) AS poc,
            ag.agreement_count IS NOT NULL AS has_agreement,
            COALESCE(ag.agreement_value_egp, 0::numeric) AS agreement_value,
            ap.max_period,
            ov.unit_code IS NOT NULL AS unit_over_1m,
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
           FROM cases c
             LEFT JOIN units u ON u.unit_code = c.unit_code
             LEFT JOIN case_links cl ON cl.case_id = c.id
             LEFT JOIN LATERAL case_link_dates(cl.predecessor_id, cl.relation, cl.lag_days) lk(link_start, link_finish) ON true
             LEFT JOIN LATERAL ( SELECT p.poc AS poc_current,
                    p.week_start AS poc_week_start,
                    p.entered_at AS poc_entered_at
                   FROM poc_updates p
                  WHERE p.case_id = c.id
                  ORDER BY p.entered_at DESC
                 LIMIT 1) lp ON true
             LEFT JOIN LATERAL ( SELECT p.poc AS poc_previous
                   FROM poc_updates p
                  WHERE p.case_id = c.id
                  ORDER BY p.entered_at DESC
                 OFFSET 1
                 LIMIT 1) pp ON true
             LEFT JOIN LATERAL ( SELECT sum(a.total * COALESCE(a.rate, 1::numeric)) AS agreement_value_egp,
                    NULLIF(count(*), 0) AS agreement_count
                   FROM agreements a
                  WHERE a.case_id = c.id) ag ON true
             LEFT JOIN LATERAL ( SELECT a.subcontractor AS contractor,
                    string_agg(a.subcontract_serial, ', '::text ORDER BY a.agreement_id) AS contractor_serials
                   FROM agreements a
                  WHERE a.case_id = c.id
                  GROUP BY a.subcontractor
                  ORDER BY (sum(a.total * COALESCE(a.rate, 1::numeric))) DESC NULLS LAST, a.subcontractor
                 LIMIT 1) tc ON true
             LEFT JOIN LATERAL ( SELECT string_agg(pm.name, ' / '::text ORDER BY a.assignment_type, pm.name) AS pm_names,
                    array_agg(pm.id) AS pm_ids
                   FROM assignments a
                     JOIN project_managers pm ON pm.id = a.pm_id
                  WHERE a.case_id = c.id AND a.to_date IS NULL AND (a.assignment_type = ANY (ARRAY['current'::assignment_type, 'shared'::assignment_type]))) cp ON true
             LEFT JOIN LATERAL ( SELECT max(COALESCE(a.period_days, 0)) AS max_period
                   FROM agreements a
                  WHERE a.finance_system = c.finance_system AND a.quotation_id = c.quotation_id) ap ON true
             LEFT JOIN units_over_1m() ov(finance_system, unit_code) ON ov.finance_system = c.finance_system AND ov.unit_code = c.unit_code
             LEFT JOIN LATERAL ( SELECT min(p.week_start) AS first_progress_week
                   FROM poc_updates p
                  WHERE p.case_id = c.id AND p.poc > 0::numeric) fp ON true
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
                    WHEN b.cd IS NOT NULL THEN LEAST(b.cd,
                    CASE
                        WHEN b.max_period > 0 THEN b.max_period
                        WHEN b.scope_days > 0 THEN b.scope_days
                        ELSE GREATEST(b.cd - 30, 30)
                    END)
                    ELSE NULL::integer
                END, b.duration_days, b.cd) AS duration,
            b.link_start,
            b.link_finish,
                CASE
                    WHEN b.planned_start_set IS NOT NULL THEN b.planned_start_set
                    WHEN b.link_start IS NOT NULL THEN b.link_start
                    WHEN b.link_finish IS NOT NULL THEN b.link_finish - case_duration_days(b.cd, b.max_period, b.scope_days, b.duration_days)
                    WHEN NOT b.unit_found THEN b.invoice_paid_on + 30
                    WHEN b.stream = 'before_delivery'::ew_stream THEN
                    CASE
                        WHEN b.handed THEN NULL::date
                        ELSE GREATEST(b.invoice_paid_on + 30, (b.delivery_date - '6 mons'::interval)::date)
                    END
                    WHEN b.stream = 'after_delivery'::ew_stream THEN
                    CASE
                        WHEN b.handed THEN
                        CASE
                            WHEN b.handover_date IS NULL THEN b.invoice_paid_on + 30
                            ELSE GREATEST(b.invoice_paid_on + 30, b.handover_date + 30)
                        END
                        WHEN b.handover_date IS NULL OR b.today > b.handover_date THEN b.today + 30
                        ELSE b.handover_date + 30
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
                CASE
                    WHEN d_1.stream = 'after_delivery'::ew_stream THEN d_1.planned_start + d_1.cd
                    ELSE d_1.delivery_date
                END AS contract_finish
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
                    WHEN f.planned_finish_set IS NOT NULL THEN f.planned_finish_set
                    WHEN f.link_finish IS NOT NULL THEN f.link_finish
                    WHEN f.link_start IS NOT NULL AND f.planned_start_set IS NULL THEN f.planned_start + f.duration
                    WHEN f.stream = 'before_delivery'::ew_stream THEN f.contract_finish - 30
                    ELSE f.planned_start + f.duration
                END AS planned_finish,
                CASE
                    WHEN f.actual_start > (f.planned_start + 30) THEN f.actual_start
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
                    WHEN m.status = ANY (ARRAY['not_started'::case_status, 'unassigned'::case_status, 'cancelled'::case_status]) THEN 0::numeric
                    WHEN m.max_planned IS NULL OR m.line_start IS NULL THEN NULL::numeric
                    WHEN m.today >= m.max_planned THEN 1::numeric
                    WHEN (m.max_planned - m.line_start) <= 0 THEN 1::numeric
                    ELSE GREATEST(0::numeric, LEAST(1::numeric, (m.today - m.line_start)::numeric / (m.max_planned - m.line_start)::numeric))
                END AS pm_target_today,
                CASE
                    WHEN m.status = ANY (ARRAY['not_started'::case_status, 'unassigned'::case_status, 'cancelled'::case_status]) THEN 0::numeric
                    WHEN m.max_contractual IS NULL OR m.line_start IS NULL THEN NULL::numeric
                    WHEN m.today >= m.max_contractual THEN 1::numeric
                    WHEN m.max_contractual <= m.line_start THEN 1::numeric
                    ELSE GREATEST(0::numeric, LEAST(1::numeric, (m.today - m.line_start)::numeric / (m.max_contractual - m.line_start)::numeric))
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
                    WHEN t.status = ANY (ARRAY['completed'::case_status, 'hold'::case_status]) THEN 0::numeric
                    WHEN t.revised_finish IS NOT NULL THEN
                    CASE
                        WHEN t.today > t.revised_finish THEN (t.today - t.revised_finish)::numeric
                        WHEN t.planned_finish IS NULL THEN 0::numeric
                        ELSE GREATEST((t.pm_target_today - t.poc) * t.duration::numeric, 0::numeric)
                    END
                    WHEN t.planned_finish IS NULL THEN NULL::numeric
                    WHEN t.today > t.planned_finish THEN (t.today - t.planned_finish)::numeric
                    ELSE GREATEST((t.pm_target_today - t.poc) * t.duration::numeric, 0::numeric)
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
                    WHEN d_1.stream = 'before_delivery'::ew_stream AND d_1.category = 'works'::case_category THEN COALESCE(d_1.bd_product_group, bd_group_for_scope(d_1.scope_of_work))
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
                    WHEN w.bd_group IS NOT NULL AND w.delivery_date IS NOT NULL THEN COALESCE(w.actual_start, w.first_progress_week, (w.delivery_date -
                    CASE w.bd_group
                        WHEN 'built_form'::text THEN '1 year 3 mons'::interval
                        ELSE '6 mons'::interval
                    END)::date)
                    ELSE NULL::date
                END AS bd_window_start,
                CASE
                    WHEN w.bd_group IS NOT NULL THEN w.delivery_date - 30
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
                    WHEN b.bd_window_start IS NULL OR b.bd_window_end IS NULL THEN NULL::numeric
                    WHEN b.bd_window_end <= b.bd_window_start THEN
                    CASE
                        WHEN b.today >= b.bd_window_end THEN 1
                        ELSE 0
                    END::numeric
                    ELSE GREATEST(0::numeric, LEAST(1::numeric, (b.today - b.bd_window_start)::numeric / (b.bd_window_end - b.bd_window_start)::numeric))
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
            WHEN category = 'works'::case_category AND amount_before_vat_egp IS NOT NULL THEN (1::numeric - COALESCE(poc_current, 0::numeric)) * amount_before_vat_egp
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
            WHEN category = 'works'::case_category AND NOT has_agreement AND invoice_paid_on IS NOT NULL THEN working_days(invoice_paid_on, today + 1) - 1
            ELSE NULL::integer
        END AS open_agreement_days,
        CASE
            WHEN agreement_value < 100000::numeric THEN 1
            WHEN agreement_value < 500000::numeric THEN 2
            WHEN agreement_value < 1000000::numeric THEN 3
            ELSE 4
        END AS project_weight,
        CASE
            WHEN (status = ANY (ARRAY['hold'::case_status, 'cancelled'::case_status, 'completed'::case_status, 'void'::case_status])) OR fee_type = 'design'::fee_type OR lower(COALESCE(scope_of_work, ''::text)) = 'design fees'::text THEN 'No need'::text
            WHEN unit_over_1m THEN 'PC Team'::text
            ELSE pm_names
        END AS updates_by,
    bd_group,
    bd_window_start,
    bd_window_end,
    bd_target_today,
    bd_status(status, poc, bd_window_start, bd_window_end, bd_target_today, today, readiness_date, revised_finish) AS bd_status,
    COALESCE(schedule_index(status, stream, category, scope_of_work, contractor, planned_start, today, target_today, poc, delayed_days, max_contractual, false), bd_status(status, poc, bd_window_start, bd_window_end, bd_target_today, today, readiness_date, revised_finish)) AS schedule_status,
    (cr).is_legacy AS is_legacy
   FROM bd_target d;

-- ---------------------------------------------------------------- setting the link
create or replace function public.set_case_link(
  p_case_id uuid, p_predecessor_id uuid, p_relation text, p_lag_days integer, p_note text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_case cases%rowtype;
  v_pred cases%rowtype;
  v_old text;
  v_walk uuid;
  v_depth integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can set a sequence of works.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id;
  select * into v_pred from cases where id = p_predecessor_id;
  if v_case.id is null or v_pred.id is null then
    raise exception 'That case was not found.' using errcode = 'P0002';
  end if;
  if p_case_id = p_predecessor_id then
    raise exception 'A case cannot follow itself.' using errcode = '23514';
  end if;
  if v_case.unit_code is distinct from v_pred.unit_code then
    raise exception 'A sequence of works is between two cases of the same unit.' using errcode = '23514';
  end if;
  if p_relation is null or p_relation not in ('FS', 'SS', 'FF', 'SF') then
    raise exception 'Choose how the two cases follow each other.' using errcode = '23514';
  end if;
  if coalesce(p_lag_days, 0) not between -365 and 730 then
    raise exception 'The gap must be between -365 and 730 days.' using errcode = '23514';
  end if;
  -- the other case must not already follow this one, directly or down a chain
  v_walk := p_predecessor_id;
  while v_walk is not null and v_depth < 20 loop
    select l.predecessor_id into v_walk from case_links l where l.case_id = v_walk;
    if v_walk = p_case_id then
      raise exception 'Those two cases would follow each other in a circle.' using errcode = '23514';
    end if;
    v_depth := v_depth + 1;
  end loop;

  select (select case_ref from cases where id = l.predecessor_id) || ' ' || l.relation || ' ' || l.lag_days
    into v_old from case_links l where l.case_id = p_case_id;
  insert into case_links (case_id, predecessor_id, relation, lag_days, created_by)
  values (p_case_id, p_predecessor_id, p_relation, coalesce(p_lag_days, 0), auth.uid())
  on conflict (case_id) do update
    set predecessor_id = excluded.predecessor_id, relation = excluded.relation,
        lag_days = excluded.lag_days, created_by = auth.uid(), created_at = now();
  perform public.write_change('cases', p_case_id, 'sequence_of_works', v_old,
    v_pred.case_ref || ' ' || p_relation || ' ' || coalesce(p_lag_days, 0), p_note);
end $$;

-- Removing the link: an admin removes the row itself (the policy below); the
-- removal is written to the change history by this trigger.
create policy case_links_admin_remove on public.case_links
  for delete using (public.is_admin());
create or replace function public.case_link_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- not when the case itself is being removed
  if exists (select 1 from cases where id = old.case_id) then
    insert into change_log (table_name, record_id, field, old_value, new_value, note, changed_by)
    values ('cases', old.case_id, 'sequence_of_works',
            coalesce((select case_ref from cases where id = old.predecessor_id), '?') || ' ' || old.relation || ' ' || old.lag_days,
            null, 'Sequence of works removed', auth.uid());
  end if;
  return old;
end $$;
revoke execute on function public.case_link_removed() from public, anon, authenticated;
create trigger case_links_removed after delete on public.case_links
  for each row execute function public.case_link_removed();

revoke execute on function public.set_case_link(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.set_case_link(uuid, uuid, text, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------- targets
-- generate_targets as it stands, with one change: a Before Delivery case is
-- measured to its planned finish as revised (Max Planned: a hold, a revised
-- date or a sequence of works moves it), not to the unit's contractual
-- delivery date. A case with no planned finish falls back to the delivery date.
CREATE OR REPLACE FUNCTION public.generate_targets(p_month date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_month_end date := (p_month + interval '1 month' - interval '1 day')::date;
  v_stream public.ew_stream;
  v_deficit numeric;
  r record;
  v_add numeric;
  v_n integer;
  v_gen integer;
begin
  perform public.assert_target_month_open(p_month);
  insert into target_months (month, generation, generated_at, generated_by) values (p_month, 1, now(), auth.uid())
  on conflict (month) do update
    set generation = target_months.generation + 1, generated_at = now(), generated_by = auth.uid()
  returning generation into v_gen;

  insert into case_targets (month, generation, case_id, stream, amount_before_vat_egp, current_poc, deadline_date, deadline_pct)
  select p_month, v_gen, o.id, o.stream, o.amount_before_vat_egp, o.poc,
         case when o.stream = 'after_delivery' then o.max_planned else coalesce(o.max_planned, u.delivery_date) end,
         greatest(0, least(1 - o.poc,
           case
             when o.stream = 'after_delivery' then
               case
                 when o.max_planned is null or coalesce(o.actual_start, o.planned_start) is null then 0
                 when v_month_end >= o.max_planned or o.max_planned <= coalesce(o.actual_start, o.planned_start) then 1
                 else greatest(0, least(1, (v_month_end - coalesce(o.actual_start, o.planned_start))::numeric
                                           / (o.max_planned - coalesce(o.actual_start, o.planned_start))))
               end - o.poc
             else
               case
                 when coalesce(o.max_planned, u.delivery_date) is null then 0
                 else (1 - o.poc) / greatest(1,
                        (extract(year from coalesce(o.max_planned, u.delivery_date)) - extract(year from p_month)) * 12
                        + extract(month from coalesce(o.max_planned, u.delivery_date)) - extract(month from p_month) + 1)
               end
           end))
  from (
    select c.id, c.stream, c.amount_before_vat_egp, c.unit_code, c.actual_start, c.planned_start, c.max_planned,
           coalesce(c.poc_current, 0) as poc
    from case_overview c
    where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
      and c.status in ('unassigned', 'not_started', 'in_progress')
      and coalesce(c.amount_before_vat_egp, 0) > 0
      and coalesce(c.poc_current, 0) < 1
  ) o
  left join units u on u.unit_code = o.unit_code;
  get diagnostics v_n = row_count;

  -- raise per stream until the requirement is met
  foreach v_stream in array array['after_delivery', 'before_delivery']::public.ew_stream[] loop
    select coalesce(q.amount_egp, 0) - coalesce((select sum(t.deadline_pct * t.amount_before_vat_egp)
                                                 from case_targets t where t.month = p_month and t.generation = v_gen
                                                   and t.stream = v_stream), 0)
      into v_deficit
    from (select 1) x left join target_requirements q on q.month = p_month and q.stream = v_stream;
    continue when v_deficit is null or v_deficit <= 0;
    for r in
      select t.case_id, t.amount_before_vat_egp, 1 - t.current_poc - t.deadline_pct as room
      from case_targets t join cases c on c.id = t.case_id
      where t.month = p_month and t.generation = v_gen and t.stream = v_stream
        and (t.current_poc > 0 or c.status = 'in_progress')
        and 1 - t.current_poc - t.deadline_pct > 0.00001
      order by t.deadline_date nulls last, t.case_id
    loop
      exit when v_deficit <= 0;
      v_add := least(r.room, v_deficit / r.amount_before_vat_egp);
      update case_targets set raised_pct = v_add
      where month = p_month and generation = v_gen and case_id = r.case_id;
      v_deficit := v_deficit - v_add * r.amount_before_vat_egp;
    end loop;
  end loop;
  return v_n;
end $$;

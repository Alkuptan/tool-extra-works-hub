-- 0033_old_sheet_fill
-- (1) The Legacy tag: old, closed cases kept for the record. Everyone who
--     could see them still can; only an admin can change them. Which cases
--     are legacy follows two dates the admin moves.
-- (2) Filling the register from OLD planning workbooks (2024, 2025).
-- docs/SPEC.md → "Legacy cases", "Old planning sheets"; plan 023.
-- Additive only; no new table.

-- ---------------------------------------------------------------- the tag
alter table public.cases add column if not exists is_legacy boolean not null default false;
-- set by hand on this case: the rule below then leaves it alone
alter table public.cases add column if not exists legacy_manual boolean not null default false;
create index if not exists cases_is_legacy_idx on public.cases (is_legacy) where is_legacy;

-- ---------------------------------------------------------------- only an admin changes a legacy case
-- One rule for every way a PM can change a case (progress, status and notes,
-- requests, updates, client emails): refused on a legacy case. The owner's
-- scripts and the database's own work (no signed-in person) pass.
create or replace function public.refuse_legacy_change() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_legacy boolean;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_table_name = 'cases' then
    v_legacy := old.is_legacy;
  elsif tg_table_name = 'client_emails' then
    select bool_or(c.is_legacy) into v_legacy from cases c where c.id = any (new.case_ids);
  elsif tg_table_name = 'case_log' then
    -- a newsletter marked sent logs itself against one of the unit's cases
    if new.case_id is null or new.edition_unit_id is not null then return new; end if;
    select c.is_legacy into v_legacy from cases c where c.id = new.case_id;
  else
    select c.is_legacy into v_legacy from cases c where c.id = new.case_id;
  end if;
  if coalesce(v_legacy, false) then
    raise exception 'This is a legacy case: only an admin can change it.' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke execute on function public.refuse_legacy_change() from public, anon, authenticated;

create trigger cases_legacy_guard before update on public.cases
  for each row execute function public.refuse_legacy_change();
create trigger poc_updates_legacy_guard before insert on public.poc_updates
  for each row execute function public.refuse_legacy_change();
create trigger case_requests_legacy_guard before insert on public.case_requests
  for each row execute function public.refuse_legacy_change();
create trigger case_log_legacy_guard before insert on public.case_log
  for each row execute function public.refuse_legacy_change();
create trigger client_emails_legacy_guard before insert on public.client_emails
  for each row execute function public.refuse_legacy_change();

-- An admin tags or untags one case, with a note (in the change history).
create or replace function public.set_case_legacy(p_case_id uuid, p_legacy boolean, p_note text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_old boolean;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  if p_legacy is null then raise exception 'Say legacy or not.' using errcode = '23514'; end if;
  select is_legacy into v_old from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_old = p_legacy then
    update cases set legacy_manual = true where id = p_case_id;
    return;
  end if;
  update cases set is_legacy = p_legacy, legacy_manual = true where id = p_case_id;
  perform public.write_change('cases', p_case_id, 'is_legacy', v_old::text, p_legacy::text, p_note);
end
$$;
revoke execute on function public.set_case_legacy(uuid, boolean, text) from public, anon;
grant execute on function public.set_case_legacy(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- the legacy rule: two dates the admin moves
-- A closed case (completed, cancelled, void) or a fees invoice is legacy when
--   * it finished before "finished before" (its actual finish, else iGouna's
--     completion date); or
--   * it has no finish date at all and was paid before "paid before" (its
--     invoice paid date, else its invoice date). Many old cases never had a
--     finish date typed, so they are judged by when they were paid, with a
--     date of their own to keep that guess on the safe side.
-- An open case is never legacy by the rule. A case tagged or untagged by hand
-- keeps what was chosen.
create or replace function public.legacy_by_rule(c public.cases, p_finished_before date, p_paid_before date)
returns boolean
language sql immutable
as $$
  select (c.category = 'fees' or c.status in ('completed', 'cancelled', 'void'))
     and case
           when coalesce(c.actual_finish, c.igouna_completion_date) is not null
             then coalesce(c.actual_finish, c.igouna_completion_date) < p_finished_before
           else coalesce(c.invoice_paid_on, c.invoice_date) < p_paid_before
         end is true
$$;

insert into public.app_settings (key, value) values
  ('legacy_finished_before', '"2026-01-01"'),
  ('legacy_paid_before', '"2025-01-01"')
on conflict (key) do nothing;

-- Set the two dates and re-tag every case that was not tagged by hand.
-- An admin from the screen, or the owner's script (no signed-in person).
create or replace function public.apply_legacy_rule(p_finished_before date, p_paid_before date, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_tagged integer;
  v_untagged integer;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change the legacy rule.' using errcode = '42501';
  end if;
  if p_finished_before is null or p_paid_before is null then
    raise exception 'Both dates are needed.' using errcode = '23514';
  end if;
  if p_paid_before > p_finished_before then
    raise exception '"Paid before" cannot be later than "finished before".' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;

  update app_settings set value = to_jsonb(p_finished_before::text), updated_by = auth.uid(), updated_at = now()
  where key = 'legacy_finished_before' and value is distinct from to_jsonb(p_finished_before::text);
  update app_settings set value = to_jsonb(p_paid_before::text), updated_by = auth.uid(), updated_at = now()
  where key = 'legacy_paid_before' and value is distinct from to_jsonb(p_paid_before::text);

  with changed as (
    update cases c set is_legacy = public.legacy_by_rule(c, p_finished_before, p_paid_before)
    where not c.legacy_manual
      and c.is_legacy is distinct from public.legacy_by_rule(c, p_finished_before, p_paid_before)
    returning c.is_legacy
  )
  select count(*) filter (where is_legacy), count(*) filter (where not is_legacy)
  into v_tagged, v_untagged from changed;

  -- one line in the history for the whole change (not one per case)
  insert into change_log (table_name, record_id, record_label, field, old_value, new_value, note, changed_by)
  values ('app_settings', md5('app_settings:legacy_rule')::uuid, 'Legacy rule', 'legacy rule applied', null,
          format('finished before %s, or no finish date and paid before %s: %s tagged, %s untagged',
                 p_finished_before, p_paid_before, v_tagged, v_untagged),
          btrim(p_note), auth.uid());

  return jsonb_build_object('tagged', v_tagged, 'untagged', v_untagged,
                            'legacy', (select count(*) from cases where is_legacy));
end
$$;
revoke execute on function public.apply_legacy_rule(date, date, text) from public, anon;
grant execute on function public.apply_legacy_rule(date, date, text) to authenticated, service_role;

-- the first tagging, with the starting dates
update public.cases c set is_legacy = true
where not c.is_legacy and public.legacy_by_rule(c, '2026-01-01', '2025-01-01');

-- ---------------------------------------------------------------- the tag on the case list
-- case_overview exactly as it stands (0011 … 0028), with is_legacy appended.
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
            schedule_today() AS today
           FROM cases c
             LEFT JOIN units u ON u.unit_code = c.unit_code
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
                CASE
                    WHEN b.planned_start_set IS NOT NULL THEN b.planned_start_set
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

-- ---------------------------------------------------------------- old planning sheets
-- Unlike the live sheet update (0026 / 0032), old data never competes with
-- what the tool already holds:
--   * a field is filled only where the tool's value is empty (scope, zone,
--     dates, durations, client email, handover email status);
--   * a status is taken only when the sheet closes the case (completed,
--     cancelled, void) and the tool still has it open; Hold and Fees are
--     left alone;
--   * progress is recorded only on a works case that has no progress at all,
--     and it is DATED IN THE PAST (the row's own date, normally its actual
--     finish or the sheet's date), so it never counts as this month's work;
--   * a PM is set only on a case that never had one, dated the same way and
--     marked as inferred;
--   * the sheet's contractor goes into the notes when the register has no
--     agreement for the case.
-- Notes come in separately, from every sheet (append_sheet_notes below), and
-- the legacy tag follows the rule above once the data is in.
-- Every change is in the change history. Service key only.

create or replace function public.apply_old_sheet(p_system text, p_rows jsonb, p_note text, p_apply boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r jsonb;
  f record;
  v_case cases%rowtype;
  v_old text;
  v_new text;
  v_type text;
  v_poc numeric;
  v_pm uuid;
  v_as_of date;
  v_changes jsonb := '[]';
  v_skipped jsonb := '[]';
  v_fields constant text[] := array[
    'stream', 'scope_of_work', 'zone', 'invoice_paid_on', 'actual_start', 'actual_finish',
    'contractual_duration_days', 'duration_days', 'handover_email_status', 'status',
    'client_email'];
  v_contractor text;
begin
  perform public.assert_service_caller();
  if p_system is null or p_system not in ('GS', 'RE') then
    raise exception 'Unknown finance system.' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_as_of := nullif(r ->> 'as_of', '')::date;
    if v_as_of is null or v_as_of >= public.schedule_today() then
      raise exception 'Each old row needs a date in the past (invoice %).', r ->> 'invoice_id' using errcode = '23514';
    end if;
    select * into v_case from cases
    where finance_system = p_system and invoice_id = nullif(r ->> 'invoice_id', '')::bigint
    for update;
    if not found then
      v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why', 'not in the register');
      continue;
    end if;

    for f in select key, nullif(btrim(value), '') as value from jsonb_each_text(coalesce(r -> 'fields', '{}')) loop
      if f.value is null or not (f.key = any (v_fields)) then continue; end if;
      execute format('select %I::text from cases where id = $1', f.key) into v_old using v_case.id;
      if f.key = 'status' then
        -- only a sheet that closes a case the tool still has open
        if f.value not in ('completed', 'cancelled', 'void')
           or v_old not in ('unassigned', 'not_started', 'in_progress')
           or v_case.category = 'fees' then
          continue;
        end if;
      elsif nullif(btrim(v_old), '') is not null then
        continue; -- the tool has a value: old data does not replace it
      end if;
      select format_type(a.atttypid, a.atttypmod) into v_type
      from pg_attribute a where a.attrelid = 'public.cases'::regclass and a.attname = f.key;
      execute format('select ($1::%s)::text', v_type) into v_new using f.value;
      if v_old is not distinct from v_new then continue; end if;
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', f.key, 'old', v_old, 'new', v_new);
      if p_apply then
        execute format('update cases set %I = $1::%s where id = $2', f.key, v_type) using f.value, v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note)
        values ('cases', v_case.id, f.key, v_old, v_new, btrim(p_note));
      end if;
    end loop;

    -- the contractor the sheet names, kept in the notes when the register has
    -- no agreement to take it from
    v_contractor := nullif(btrim(coalesce(r ->> 'contractor', '')), '');
    if v_contractor is not null
       and not exists (select 1 from agreements a where a.case_id = v_case.id)
       and coalesce((select notes from cases where id = v_case.id), '') not like '%Contractor (old sheet):%' then
      select notes into v_old from cases where id = v_case.id;
      v_new := concat_ws(E'\n', nullif(btrim(coalesce(v_old, '')), ''), 'Contractor (old sheet): ' || v_contractor);
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'contractor (in notes)', 'old', null, 'new', v_contractor);
      if p_apply then
        update cases set notes = v_new where id = v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note)
        values ('cases', v_case.id, 'notes', v_old, v_new, btrim(p_note));
      end if;
    end if;

    -- progress: only where the tool has none, dated in the past
    v_poc := round(nullif(r ->> 'poc', '')::numeric, 4);
    if v_poc is not null and v_poc > 0 and v_poc <= 1 and v_case.category = 'works'
       and not exists (select 1 from poc_updates p where p.case_id = v_case.id) then
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'progress',
                                                   'old', null, 'new', v_poc::text || ' as of ' || v_as_of::text);
      if p_apply then
        insert into poc_updates (case_id, week_start, poc, reason, source, entered_at)
        values (v_case.id, public.week_start_of(v_as_of), v_poc, btrim(p_note), 'migration',
                (v_as_of::timestamp + interval '12 hours') at time zone 'Africa/Cairo');
      end if;
    end if;

    -- PM: only on a case that never had one
    if nullif(btrim(coalesce(r ->> 'pm_name', '')), '') is not null
       and not exists (select 1 from assignments a where a.case_id = v_case.id) then
      select pm.id into v_pm from project_managers pm
      where lower(pm.name) = lower(btrim(r ->> 'pm_name'))
         or lower(btrim(r ->> 'pm_name')) = any (select lower(v) from unnest(pm.name_variants) v)
      order by pm.is_active desc limit 1;
      if v_pm is null then
        v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why',
          'PM "' || btrim(r ->> 'pm_name') || '" is not in the PM list');
      else
        v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'pm', 'old', null,
                                                     'new', btrim(r ->> 'pm_name'));
        if p_apply then
          insert into assignments (case_id, pm_id, assignment_type, from_date, inferred, note)
          values (v_case.id, v_pm, 'current', v_as_of, true, btrim(p_note));
          update cases set status = 'not_started' where id = v_case.id and status = 'unassigned';
        end if;
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', p_apply, 'changes', v_changes, 'skipped', v_skipped);
end
$$;
revoke execute on function public.apply_old_sheet(text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.apply_old_sheet(text, jsonb, text, boolean) to service_role;

-- ---------------------------------------------------------------- notes from every sheet
-- Keeps what was written in the Notes columns of ANY planning workbook, old
-- or current, on the case it belongs to. A note is added under what the case
-- already has, labelled with its workbook, unless the case's notes already
-- contain those words. Nothing is ever removed. Service key only.
create or replace function public.append_sheet_notes(p_system text, p_rows jsonb, p_label text, p_note text, p_apply boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r jsonb;
  v_id uuid;
  v_ref text;
  v_old text;
  v_new text;
  v_text text;
  v_added integer := 0;
  v_kept integer := 0;
  v_missing integer := 0;
begin
  perform public.assert_service_caller();
  if p_system is null or p_system not in ('GS', 'RE') then
    raise exception 'Unknown finance system.' using errcode = '23514';
  end if;
  if char_length(btrim(coalesce(p_label, ''))) < 2 or char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'A label and a note are required.' using errcode = '23514';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_text := nullif(btrim(coalesce(r ->> 'note', '')), '');
    if v_text is null then continue; end if;
    select id, case_ref, notes into v_id, v_ref, v_old from cases
    where finance_system = p_system and invoice_id = nullif(r ->> 'invoice_id', '')::bigint
    for update;
    if not found then v_missing := v_missing + 1; continue; end if;
    if position(lower(v_text) in lower(coalesce(v_old, ''))) > 0 then
      v_kept := v_kept + 1;
      continue;
    end if;
    v_new := left(concat_ws(E'\n', nullif(btrim(coalesce(v_old, '')), ''), '[' || btrim(p_label) || '] ' || v_text), 5000);
    v_added := v_added + 1;
    if p_apply then
      update cases set notes = v_new where id = v_id;
      insert into change_log (table_name, record_id, field, old_value, new_value, note)
      values ('cases', v_id, 'notes', v_old, v_new, btrim(p_note));
    end if;
  end loop;
  return jsonb_build_object('applied', p_apply, 'added', v_added, 'already_there', v_kept, 'not_in_register', v_missing);
end
$$;
revoke execute on function public.append_sheet_notes(text, jsonb, text, text, boolean) from public, anon, authenticated;
grant execute on function public.append_sheet_notes(text, jsonb, text, text, boolean) to service_role;

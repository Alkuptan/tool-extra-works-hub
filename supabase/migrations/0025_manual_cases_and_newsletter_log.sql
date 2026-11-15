-- 0025_manual_cases_and_newsletter_log
-- (1) An admin adds a case by hand (docs/SPEC.md → thing 1, plan 016).
-- (2) A newsletter marked sent becomes an "update sent" on the unit's log.
-- Additive only; no new table.

-- ---------------------------------------------------------------- a case added by hand
-- Admin only. With no invoice number the case gets a placeholder (from
-- 900,000,001 up, per finance system) and is marked as such. The case is "not
-- in the iGouna report" until an import brings the same invoice number, which
-- then fills the imported fields as for any other case.
create or replace function public.admin_create_case(p jsonb, p_note text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_system text := upper(btrim(coalesce(p ->> 'finance_system', '')));
  v_invoice bigint := nullif(btrim(coalesce(p ->> 'invoice_id', '')), '')::bigint;
  v_placeholder boolean := false;
  v_category public.case_category := coalesce(nullif(p ->> 'category', ''), 'works')::public.case_category;
  v_fee public.fee_type := nullif(p ->> 'fee_type', '')::public.fee_type;
  v_unit text := nullif(btrim(coalesce(p ->> 'unit_code', '')), '');
  v_amount numeric := nullif(btrim(coalesce(p ->> 'amount_before_vat_egp', '')), '')::numeric;
  v_total numeric := nullif(btrim(coalesce(p ->> 'total_incl_vat_egp', '')), '')::numeric;
  v_cd integer := nullif(btrim(coalesce(p ->> 'contractual_duration_days', '')), '')::integer;
  v_d integer := nullif(btrim(coalesce(p ->> 'duration_days', '')), '')::integer;
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can add a case.' using errcode = '42501';
  end if;
  if v_system not in ('GS', 'RE') then
    raise exception 'Choose the finance system.' using errcode = '23514';
  end if;
  if v_unit is null then
    raise exception 'A case needs a unit.' using errcode = '23514';
  end if;
  if v_amount is null or v_amount < 0 then
    raise exception 'Enter the invoice amount before VAT.' using errcode = '23514';
  end if;
  if (v_cd is not null and v_cd <= 0) or (v_d is not null and v_d <= 0) then
    raise exception 'A duration is a number of days above zero.' using errcode = '23514';
  end if;
  if v_category = 'works' then
    v_fee := null;
    if nullif(p ->> 'stream', '') is null then
      raise exception 'Choose After Delivery or Before Delivery.' using errcode = '23514';
    end if;
  else
    v_fee := coalesce(v_fee, 'other');
  end if;

  if v_invoice is null then
    -- one at a time per finance system, so two admins cannot get the same number
    perform pg_advisory_xact_lock(hashtext('admin_create_case:' || v_system));
    select greatest(coalesce(max(invoice_id), 900000000), 900000000) + 1 into v_invoice
    from cases where finance_system = v_system and placeholder_invoice_number and invoice_id >= 900000000;
    v_placeholder := true;
  elsif v_invoice <= 0 then
    raise exception 'The invoice number must be above zero.' using errcode = '23514';
  elsif exists (select 1 from cases where finance_system = v_system and invoice_id = v_invoice) then
    raise exception 'That invoice is already in the register.' using errcode = '23514';
  end if;

  insert into cases (
    finance_system, invoice_id, quotation_id, invoice_date, invoice_paid_on, client_name, client_email,
    unit_code, zone, service, scope_of_work, stream, category, fee_type, status, record_class,
    amount_before_vat_egp, total_incl_vat_egp, contractual_duration_days, duration_days, notes,
    in_igouna_report, placeholder_invoice_number)
  values (
    v_system, v_invoice,
    nullif(btrim(coalesce(p ->> 'quotation_id', '')), '')::bigint,
    nullif(p ->> 'invoice_date', '')::date,
    nullif(p ->> 'invoice_paid_on', '')::date,
    nullif(btrim(coalesce(p ->> 'client_name', '')), ''),
    nullif(btrim(coalesce(p ->> 'client_email', '')), ''),
    v_unit,
    nullif(btrim(coalesce(p ->> 'zone', '')), ''),
    nullif(btrim(coalesce(p ->> 'scope_of_work', '')), ''),
    nullif(btrim(coalesce(p ->> 'scope_of_work', '')), ''),
    nullif(p ->> 'stream', '')::public.ew_stream,
    v_category, v_fee,
    case when v_category = 'fees' then 'fees' else 'unassigned' end::public.case_status,
    'active',
    v_amount, coalesce(v_total, v_amount), v_cd, v_d,
    nullif(btrim(coalesce(p ->> 'notes', '')), ''),
    false, v_placeholder)
  returning id into v_id;

  perform public.write_change('cases', v_id, 'created', null, 'added by hand', p_note);
  return v_id;
end
$$;
revoke execute on function public.admin_create_case(jsonb, text) from public, anon;
grant execute on function public.admin_create_case(jsonb, text) to authenticated;

-- ---------------------------------------------------------------- newsletters sent -> the unit's log
-- The log entry a newsletter made, so un-sending can take it back.
alter table public.case_log add column if not exists edition_unit_id uuid
  references public.edition_units (id) on delete set null;
create index if not exists case_log_edition_unit_idx on public.case_log (edition_unit_id)
  where edition_unit_id is not null;

-- Marking a unit's newsletter sent records one "update sent" for the unit, on
-- the day it was sent; un-marking it removes that entry (kept, marked
-- removed). The entry is filed on a works case of the unit so the PM who
-- holds it sees it: the sender's own case first, then an open one, then the
-- newest. Security definer: nobody writes case_log directly.
create or replace function public.sync_newsletter_log() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_unit text;
  v_case cases%rowtype;
  v_pm uuid;
  v_label text;
begin
  if new.sent_at is not null and (tg_op = 'INSERT' or old.sent_at is null) then
    if exists (select 1 from case_log where edition_unit_id = new.id and removed_at is null) then
      return new;
    end if;
    select unit_code into v_unit from units where id = new.unit_id;
    if v_unit is null then return new; end if;
    v_pm := public.current_pm_id();
    select c.* into v_case
    from cases c
    where (lower(btrim(c.unit_code)) = lower(btrim(v_unit))
           or public.unit_loose_key(c.unit_code) = public.unit_loose_key(v_unit))
      and c.category = 'works' and c.record_class <> 'historic' and c.status not in ('void', 'cancelled')
    order by (v_pm is not null and exists (
                select 1 from assignments a
                where a.case_id = c.id and a.pm_id = v_pm and a.to_date is null
                  and a.assignment_type in ('current', 'shared'))) desc,
             (c.status in ('unassigned', 'not_started', 'in_progress', 'hold')) desc,
             c.invoice_date desc nulls last, c.id
    limit 1;
    if v_case.id is not null and v_pm is null then
      select a.pm_id into v_pm from assignments a
      where a.case_id = v_case.id and a.to_date is null and a.assignment_type = 'current'
      order by a.from_date desc limit 1;
    end if;
    select 'Newsletter sent: ' || e.footer_label || ', ' || to_char(e.footer_date, 'DD Mon YYYY')
      into v_label from editions e where e.id = new.edition_id;
    insert into case_log (unit_code, case_id, pm_id, kind, logged_on, note, created_by, edition_unit_id)
    values (coalesce(v_case.unit_code, v_unit), v_case.id, v_pm, 'update',
            (new.sent_at at time zone 'Africa/Cairo')::date,
            coalesce(v_label, 'Newsletter sent'), coalesce(new.sent_by, auth.uid()), new.id);
  elsif tg_op = 'UPDATE' and new.sent_at is null and old.sent_at is not null then
    update case_log set removed_at = now()
    where edition_unit_id = new.id and removed_at is null;
  end if;
  return new;
end
$$;
revoke execute on function public.sync_newsletter_log() from public, anon, authenticated;

create trigger edition_units_log_sent
  after insert or update of sent_at on public.edition_units
  for each row execute function public.sync_newsletter_log();

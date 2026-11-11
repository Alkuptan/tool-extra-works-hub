-- The rules of the register, as security-definer functions. Every write to
-- cases, assignments, poc_updates, units and the change log goes through here.
-- Each function re-checks who is calling; RLS stays the backstop for reads.

-- Saturday that starts the week containing p_day.
create or replace function public.week_start_of(p_day date)
returns date
language sql immutable
as $$
  select p_day - ((extract(dow from p_day)::int + 1) % 7)
$$;

-- Fee type from iGouna's service text and the scope of work.
create or replace function public.guess_fee_type(p_service text, p_scope text)
returns public.fee_type
language sql immutable
as $$
  select case
    when s ~ 'administrative fee|admin fee' then 'admin'
    when s ~ 'storage' then 'storage'
    when s ~ 'violation' then 'violation'
    when s ~ '(^|\| )land( |$)' or s ~ 'land utiliz' then 'land_utilization'
    when s ~ 'design fee|fees for preparing and designing|designing fees' then 'design'
    when left(s, 80) ~ '\mfees?\M' then 'other'
    else null
  end::public.fee_type
  from (select lower(coalesce(p_service, '') || ' | ' || coalesce(p_scope, '')) as s) t
$$;

create or replace function public.write_change(
  p_table text, p_record uuid, p_field text, p_old text, p_new text, p_note text
) returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required for this change.' using errcode = '23514';
  end if;
  insert into change_log (table_name, record_id, field, old_value, new_value, note, changed_by)
  values (p_table, p_record, p_field, p_old, p_new, btrim(p_note), auth.uid());
end
$$;
revoke execute on function public.write_change(text, uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- POC
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
begin
  if not (v_admin or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'fees' then
    raise exception 'Fees have no progress to record.' using errcode = '23514';
  end if;
  if v_case.record_class = 'historic' or v_case.status in ('cancelled', 'void') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_poc is null or p_poc < 0 or p_poc > 1 then
    raise exception 'Progress must be between 0 and 100%%.' using errcode = '23514';
  end if;

  select poc into v_last from poc_updates where case_id = p_case_id order by entered_at desc limit 1;
  if v_last is not null and p_poc < v_last then
    if not v_admin then
      raise exception 'Progress cannot go down. Ask an admin to correct it.' using errcode = '42501';
    end if;
    if p_reason is null or char_length(btrim(p_reason)) < 3 then
      raise exception 'A reason is required to lower the progress.' using errcode = '23514';
    end if;
  end if;

  insert into poc_updates (case_id, week_start, poc, reason, entered_by)
  values (p_case_id, public.week_start_of(current_date), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc >= 1 and v_case.status in ('not_started', 'in_progress') then
    update cases set status = 'completed', actual_finish = coalesce(actual_finish, current_date) where id = p_case_id;
  elsif p_poc > 0 and p_poc < 1 and v_case.status in ('not_started', 'completed') then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, current_date) where id = p_case_id;
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;
revoke execute on function public.record_poc(uuid, numeric, text) from public, anon;
grant execute on function public.record_poc(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------- PM edits
create or replace function public.pm_update_case(
  p_case_id uuid, p_status public.case_status, p_notes text, p_hold_reason text, p_action_required text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare v_old public.case_status;
begin
  if not (public.is_admin() or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select status into v_old from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if p_status is distinct from v_old then
    if not public.is_admin() and p_status not in ('not_started', 'in_progress', 'hold', 'completed') then
      raise exception 'Only an admin can set that status.' using errcode = '42501';
    end if;
    if p_status = 'hold' and (p_hold_reason is null or char_length(btrim(p_hold_reason)) < 3) then
      raise exception 'A hold needs a reason.' using errcode = '23514';
    end if;
  end if;
  update cases set
    status = p_status,
    notes = nullif(btrim(coalesce(p_notes, '')), ''),
    hold_reason = nullif(btrim(coalesce(p_hold_reason, '')), ''),
    action_required = nullif(btrim(coalesce(p_action_required, '')), '')
  where id = p_case_id;
end
$$;
revoke execute on function public.pm_update_case(uuid, public.case_status, text, text, text) from public, anon;
grant execute on function public.pm_update_case(uuid, public.case_status, text, text, text) to authenticated;

-- ---------------------------------------------------------------- admin edits
-- One field at a time, always with a note. Imported fields become "overridden"
-- so a later import reports a difference instead of replacing them.
create or replace function public.admin_update_case_field(
  p_case_id uuid, p_field text, p_value text, p_note text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_old text;
  v_imported constant text[] := array[
    'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
    'client_name', 'unit_code', 'quotation_id', 'invoice_date', 'service', 'sector', 'unit_type'];
  v_typed constant text[] := array[
    'stream', 'category', 'fee_type', 'record_class', 'status', 'scope_of_work', 'zone',
    'invoice_paid_on', 'actual_start', 'contractual_duration_days', 'duration_days', 'revised_finish',
    'contractual_revised_finish', 'actual_finish', 'ew_expected_finish', 'client_email'];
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
$$;
revoke execute on function public.admin_update_case_field(uuid, text, text, text) from public, anon;
grant execute on function public.admin_update_case_field(uuid, text, text, text) to authenticated;

create or replace function public.admin_update_unit_field(
  p_unit_id uuid, p_field text, p_value text, p_note text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_old text;
  v_type text;
  v_allowed constant text[] := array[
    'project', 'built_up_area', 'grace_period', 'contract_date', 'delivery_date', 'readiness_date',
    'snag_start_date', 'handover_notice_date', 'handover_date', 'sales_status', 'pm_status', 'cr_status', 'status'];
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  if not (p_field = any (v_allowed)) then
    raise exception 'That field cannot be changed here.' using errcode = '23514';
  end if;
  p_value := nullif(btrim(coalesce(p_value, '')), '');
  perform 1 from units where id = p_unit_id for update;
  if not found then raise exception 'Unit not found.' using errcode = 'P0002'; end if;
  execute format('select %I::text from units where id = $1', p_field) into v_old using p_unit_id;
  if v_old is not distinct from p_value then return; end if;
  select format_type(a.atttypid, a.atttypmod) into v_type
  from pg_attribute a where a.attrelid = 'public.units'::regclass and a.attname = p_field;
  execute format('update units set %I = $1::%s, manually_edited_fields = array(select distinct unnest(manually_edited_fields || %L)) where id = $2',
                 p_field, v_type, p_field) using p_value, p_unit_id;
  perform public.write_change('units', p_unit_id, p_field, v_old, p_value, p_note);
end
$$;
revoke execute on function public.admin_update_unit_field(uuid, text, text, text) from public, anon;
grant execute on function public.admin_update_unit_field(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------- assignments
create or replace function public.assign_case(
  p_case_id uuid, p_pm_id uuid, p_shared boolean default false, p_note text default null
) returns void
language plpgsql security definer
set search_path = public
as $$
declare v_case cases%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can assign cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'works' and v_case.stream is null then
    raise exception 'Set the stream (After or Before Delivery) before assigning.' using errcode = '23514';
  end if;
  if exists (select 1 from assignments where case_id = p_case_id and pm_id = p_pm_id
             and to_date is null and assignment_type in ('current', 'shared')) then
    return; -- already holds it
  end if;
  if not p_shared then
    -- hand over: close whoever holds it now, keep them on record
    update assignments set assignment_type = 'previous', to_date = current_date
    where case_id = p_case_id and to_date is null and assignment_type in ('current', 'shared');
  else
    update assignments set assignment_type = 'shared'
    where case_id = p_case_id and to_date is null and assignment_type = 'current';
  end if;
  insert into assignments (case_id, pm_id, assignment_type, from_date, note, created_by)
  values (p_case_id, p_pm_id, case when p_shared then 'shared' else 'current' end::public.assignment_type,
          current_date, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  if v_case.status = 'unassigned' then
    update cases set status = 'not_started' where id = p_case_id;
  end if;
end
$$;
revoke execute on function public.assign_case(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.assign_case(uuid, uuid, boolean, text) to authenticated;

-- Move every open case of one PM to another. Returns how many moved.
create or replace function public.bulk_handover(p_from_pm uuid, p_to_pm uuid, p_note text)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare v_count integer := 0; r record;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can hand cases over.' using errcode = '42501';
  end if;
  if p_from_pm = p_to_pm then
    raise exception 'Choose two different project managers.' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A handover note is required.' using errcode = '23514';
  end if;
  for r in
    select a.id, a.case_id from assignments a join cases c on c.id = a.case_id
    where a.pm_id = p_from_pm and a.to_date is null and a.assignment_type in ('current', 'shared')
      and c.record_class <> 'historic'
      and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
  loop
    update assignments set assignment_type = 'previous', to_date = current_date where id = r.id;
    if not exists (select 1 from assignments where case_id = r.case_id and pm_id = p_to_pm
                   and to_date is null and assignment_type in ('current', 'shared')) then
      insert into assignments (case_id, pm_id, assignment_type, from_date, note, created_by)
      values (r.case_id, p_to_pm, 'current', current_date, btrim(p_note), auth.uid());
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;
revoke execute on function public.bulk_handover(uuid, uuid, text) from public, anon;
grant execute on function public.bulk_handover(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------- imports
-- A blank cell arrives as "". Dropping blanks up front means a blank can never
-- wipe a stored value, and never trips a number or date conversion.
create or replace function public.jsonb_drop_blanks(p jsonb)
returns jsonb
language sql immutable
as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from jsonb_each(p)
  where value is distinct from '""'::jsonb and value is distinct from 'null'::jsonb
$$;

create or replace function public.import_begin(p_file_name text, p_report_type text, p_finance_system text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  insert into import_batches (file_name, report_type, finance_system, uploaded_by)
  values (left(p_file_name, 200), p_report_type, p_finance_system, auth.uid())
  returning id into v_id;
  return v_id;
end
$$;
revoke execute on function public.import_begin(text, text, text) from public, anon;
grant execute on function public.import_begin(text, text, text) to authenticated;

-- One chunk of invoice rows. Keys in each row object (all optional except
-- invoice_id): quotation_id, invoice_date, client_id, client_name, igouna_unit_id,
-- unit_code, sector, unit_type, service, subtotal_currency, vat_currency,
-- total_currency, rate, discount, amount_before_vat_egp, total_incl_vat_egp,
-- agreement_subtotal_egp, agreement_total_egp, igouna_completion_ratio,
-- igouna_completion_date, dry_cost_egp, dry_cost_before_tax_egp.
--
-- Rules (SPEC "Imports"): new key -> added as Unassigned; existing key -> only
-- imported fields change; a blank never wipes a value; an overridden field is
-- left alone; a changed invoice amount raises a flag.
create or replace function public.import_cases_chunk(p_batch_id uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_batch import_batches%rowtype;
  r jsonb;
  v_case cases%rowtype;
  v_new cases%rowtype;
  v_added int := 0; v_changed int := 0; v_same int := 0; v_rejected int := 0;
  v_rej jsonb := '[]'::jsonb;
  v_inv bigint;
  v_fee public.fee_type;
  v_fields constant text[] := array[
    'quotation_id', 'invoice_date', 'client_id', 'client_name', 'igouna_unit_id', 'unit_code', 'sector',
    'unit_type', 'service', 'subtotal_currency', 'vat_currency', 'total_currency', 'rate', 'discount',
    'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
    'igouna_completion_ratio', 'igouna_completion_date'];
  f text;
  v_diff boolean;
  v_dry numeric;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  select * into v_batch from import_batches where id = p_batch_id for update;
  if not found or v_batch.finished_at is not null or v_batch.report_type = 'agreement' then
    raise exception 'That import is not open for invoices.' using errcode = '23514';
  end if;

  for r in select public.jsonb_drop_blanks(e) from jsonb_array_elements(p_rows) e
  loop
    begin
      v_inv := nullif(r ->> 'invoice_id', '')::bigint;
      if v_inv is null or v_inv <= 0 then
        raise exception 'no invoice number';
      end if;
      select * into v_case from cases where finance_system = v_batch.finance_system and invoice_id = v_inv for update;

      if not found then
        v_new := jsonb_populate_record(null::cases, r);
        v_fee := public.guess_fee_type(v_new.service, null);
        insert into cases (finance_system, invoice_id, quotation_id, invoice_date, client_id, client_name,
          igouna_unit_id, unit_code, sector, unit_type, service, subtotal_currency, vat_currency, total_currency,
          rate, discount, amount_before_vat_egp, total_incl_vat_egp, agreement_subtotal_egp, agreement_total_egp,
          igouna_completion_ratio, igouna_completion_date, category, fee_type, status, record_class,
          first_batch_id, last_batch_id)
        values (v_batch.finance_system, v_inv, v_new.quotation_id, v_new.invoice_date, v_new.client_id, v_new.client_name,
          v_new.igouna_unit_id, v_new.unit_code, v_new.sector, v_new.unit_type, v_new.service, v_new.subtotal_currency,
          v_new.vat_currency, v_new.total_currency, v_new.rate, v_new.discount, v_new.amount_before_vat_egp,
          v_new.total_incl_vat_egp, v_new.agreement_subtotal_egp, v_new.agreement_total_egp,
          v_new.igouna_completion_ratio, v_new.igouna_completion_date,
          case when v_fee is null then 'works' else 'fees' end::public.case_category, v_fee,
          case when v_fee is null then 'unassigned' else 'fees' end::public.case_status, 'active',
          p_batch_id, p_batch_id)
        returning * into v_case;
        v_added := v_added + 1;
        v_diff := true;
      else
        v_diff := false;
        v_new := jsonb_populate_record(v_case, r);
        foreach f in array v_fields loop
          if (r ? f) and nullif(r ->> f, '') is not null and not (f = any (v_case.overridden_fields)) then
            if (to_jsonb(v_new) -> f) is distinct from (to_jsonb(v_case) -> f) then
              execute format('update cases set %I = ($1).%I where id = $2', f, f) using v_new, v_case.id;
              v_diff := true;
              if f = 'amount_before_vat_egp' and v_case.amount_before_vat_egp is not null then
                update cases set value_changed_flag = true where id = v_case.id;
              end if;
            end if;
          end if;
        end loop;
        if v_diff then
          update cases set last_batch_id = p_batch_id, in_igouna_report = true where id = v_case.id;
          v_changed := v_changed + 1;
        else
          v_same := v_same + 1;
        end if;
      end if;

      -- dry cost: iGouna's figure when given; never replaces a manual one
      v_dry := nullif(r ->> 'dry_cost_egp', '')::numeric;
      if v_dry is not null then
        insert into case_financials (case_id, dry_cost_egp, dry_cost_before_tax_egp, dry_cost_source)
        values (v_case.id, v_dry, nullif(r ->> 'dry_cost_before_tax_egp', '')::numeric, 'igouna')
        on conflict (case_id) do update
          set dry_cost_egp = excluded.dry_cost_egp,
              dry_cost_before_tax_egp = excluded.dry_cost_before_tax_egp,
              dry_cost_source = 'igouna'
          where case_financials.dry_cost_source <> 'manual';
      end if;

      -- agreements that arrived before their invoice
      update agreements set case_id = v_case.id
      where finance_system = v_batch.finance_system and invoice_id = v_inv and case_id is null;
    exception when others then
      v_rejected := v_rejected + 1;
      if jsonb_array_length(v_rej) < 50 then
        v_rej := v_rej || jsonb_build_object('invoice_id', r ->> 'invoice_id', 'reason', sqlerrm);
      end if;
    end;
  end loop;

  update import_batches set
    rows_added = rows_added + v_added, rows_changed = rows_changed + v_changed,
    rows_unchanged = rows_unchanged + v_same, rows_rejected = rows_rejected + v_rejected,
    rejected = (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
                  select e from jsonb_array_elements(rejected || v_rej) e limit 200) t)
  where id = p_batch_id;
  return jsonb_build_object('added', v_added, 'changed', v_changed, 'unchanged', v_same, 'rejected', v_rejected);
end
$$;
revoke execute on function public.import_cases_chunk(uuid, jsonb) from public, anon;
grant execute on function public.import_cases_chunk(uuid, jsonb) to authenticated;

-- One chunk of agreement rows: agreement_id, invoice_id, quotation_id,
-- subcontract_serial, job_number, subcontractor, engineer, period_days,
-- agreement_date, currency, rate, total.
create or replace function public.import_agreements_chunk(p_batch_id uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_batch import_batches%rowtype;
  r jsonb;
  v_old agreements%rowtype;
  v_new agreements%rowtype;
  v_added int := 0; v_changed int := 0; v_same int := 0; v_rejected int := 0;
  v_rej jsonb := '[]'::jsonb;
  v_case uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  select * into v_batch from import_batches where id = p_batch_id for update;
  if not found or v_batch.finished_at is not null or v_batch.report_type <> 'agreement' then
    raise exception 'That import is not open for agreements.' using errcode = '23514';
  end if;
  for r in select public.jsonb_drop_blanks(e) from jsonb_array_elements(p_rows) e
  loop
    begin
      v_new := jsonb_populate_record(null::agreements, r);
      if v_new.agreement_id is null then raise exception 'no agreement number'; end if;
      select id into v_case from cases where finance_system = v_batch.finance_system and invoice_id = v_new.invoice_id;
      select * into v_old from agreements where finance_system = v_batch.finance_system and agreement_id = v_new.agreement_id for update;
      if not found then
        insert into agreements (finance_system, agreement_id, invoice_id, case_id, quotation_id, subcontract_serial,
          job_number, subcontractor, engineer, period_days, agreement_date, currency, rate, total, last_batch_id)
        values (v_batch.finance_system, v_new.agreement_id, v_new.invoice_id, v_case, v_new.quotation_id,
          v_new.subcontract_serial, v_new.job_number, v_new.subcontractor, v_new.engineer, v_new.period_days,
          v_new.agreement_date, v_new.currency, v_new.rate, v_new.total, p_batch_id);
        v_added := v_added + 1;
      elsif (v_old.invoice_id, v_old.quotation_id, v_old.subcontract_serial, v_old.subcontractor, v_old.engineer,
             v_old.period_days, v_old.agreement_date, v_old.currency, v_old.rate, v_old.total, v_old.case_id)
            is distinct from
            (coalesce(v_new.invoice_id, v_old.invoice_id), coalesce(v_new.quotation_id, v_old.quotation_id),
             coalesce(v_new.subcontract_serial, v_old.subcontract_serial), coalesce(v_new.subcontractor, v_old.subcontractor),
             coalesce(v_new.engineer, v_old.engineer), coalesce(v_new.period_days, v_old.period_days),
             coalesce(v_new.agreement_date, v_old.agreement_date), coalesce(v_new.currency, v_old.currency),
             coalesce(v_new.rate, v_old.rate), coalesce(v_new.total, v_old.total), coalesce(v_case, v_old.case_id)) then
        update agreements set
          invoice_id = coalesce(v_new.invoice_id, invoice_id), quotation_id = coalesce(v_new.quotation_id, quotation_id),
          subcontract_serial = coalesce(v_new.subcontract_serial, subcontract_serial),
          job_number = coalesce(v_new.job_number, job_number),
          subcontractor = coalesce(v_new.subcontractor, subcontractor), engineer = coalesce(v_new.engineer, engineer),
          period_days = coalesce(v_new.period_days, period_days), agreement_date = coalesce(v_new.agreement_date, agreement_date),
          currency = coalesce(v_new.currency, currency), rate = coalesce(v_new.rate, rate), total = coalesce(v_new.total, total),
          case_id = coalesce(v_case, case_id), last_batch_id = p_batch_id
        where id = v_old.id;
        v_changed := v_changed + 1;
      else
        v_same := v_same + 1;
      end if;
    exception when others then
      v_rejected := v_rejected + 1;
      if jsonb_array_length(v_rej) < 50 then
        v_rej := v_rej || jsonb_build_object('agreement_id', r ->> 'agreement_id', 'reason', sqlerrm);
      end if;
    end;
  end loop;
  update import_batches set
    rows_added = rows_added + v_added, rows_changed = rows_changed + v_changed,
    rows_unchanged = rows_unchanged + v_same, rows_rejected = rows_rejected + v_rejected,
    rejected = (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
                  select e from jsonb_array_elements(rejected || v_rej) e limit 200) t)
  where id = p_batch_id;
  return jsonb_build_object('added', v_added, 'changed', v_changed, 'unchanged', v_same, 'rejected', v_rejected);
end
$$;
revoke execute on function public.import_agreements_chunk(uuid, jsonb) from public, anon;
grant execute on function public.import_agreements_chunk(uuid, jsonb) to authenticated;

create or replace function public.import_finish(p_batch_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  update import_batches set finished_at = now() where id = p_batch_id and finished_at is null;
end
$$;
revoke execute on function public.import_finish(uuid) from public, anon;
grant execute on function public.import_finish(uuid) to authenticated;

-- Before an import: how many keys are new, and does the file fit the chosen
-- finance system? Invoice numbers overlap between the two systems, so the fit
-- is judged on invoice + quotation pairs. p_keys: [{"id": <invoice or
-- agreement id>, "ref": <quotation id, or invoice id for agreements>}].
create or replace function public.import_preview(p_finance_system text, p_report_type text, p_keys jsonb)
returns jsonb
language plpgsql security definer stable
set search_path = public
as $$
declare
  v_other text := case when p_finance_system = 'GS' then 'RE' else 'GS' end;
  v_total int; v_existing int; v_fit int; v_fit_other int;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  select count(*) into v_total from jsonb_array_elements(p_keys);
  if p_report_type = 'agreement' then
    select count(*) filter (where a.finance_system = p_finance_system),
           count(*) filter (where a.finance_system = p_finance_system and a.invoice_id = (k ->> 'ref')::bigint),
           count(*) filter (where a.finance_system = v_other and a.invoice_id = (k ->> 'ref')::bigint)
      into v_existing, v_fit, v_fit_other
    from jsonb_array_elements(p_keys) k
    join agreements a on a.agreement_id = (k ->> 'id')::bigint;
  else
    select count(*) filter (where c.finance_system = p_finance_system),
           count(*) filter (where c.finance_system = p_finance_system and c.quotation_id = (k ->> 'ref')::bigint),
           count(*) filter (where c.finance_system = v_other and c.quotation_id = (k ->> 'ref')::bigint)
      into v_existing, v_fit, v_fit_other
    from jsonb_array_elements(p_keys) k
    join cases c on c.invoice_id = (k ->> 'id')::bigint;
  end if;
  return jsonb_build_object('total', v_total, 'existing', coalesce(v_existing, 0),
    'new', v_total - coalesce(v_existing, 0), 'fit', coalesce(v_fit, 0), 'fit_other', coalesce(v_fit_other, 0));
end
$$;
revoke execute on function public.import_preview(text, text, jsonb) from public, anon;
grant execute on function public.import_preview(text, text, jsonb) to authenticated;

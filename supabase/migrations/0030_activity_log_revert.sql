-- 0030_activity_log_revert
-- (1) The settings that kept no history now write to the change history.
-- (2) One activity log across the tool, for admins.
-- (3) Reverting one recorded change, only while nothing has changed it since.
-- docs/SPEC.md → "Activity log", plan 021. Additive only; no new table.

-- ---------------------------------------------------------------- the change history learns three things
-- what the record is called (for rows that are not cases or units), how to
-- find it again, and which earlier entry an entry undoes
alter table public.change_log add column if not exists record_label text;
alter table public.change_log add column if not exists record_key jsonb;
alter table public.change_log add column if not exists reverts uuid references public.change_log (id);
create index if not exists change_log_at_idx on public.change_log (changed_at desc);
create index if not exists change_log_reverts_idx on public.change_log (reverts) where reverts is not null;

-- a value as the history keeps it: plain text, or the full JSON of a list / object
create or replace function public.audit_text(v jsonb) returns text
language sql immutable as $$
  select case when jsonb_typeof(v) in ('object', 'array') then v::text else v #>> '{}' end
$$;

-- An entry written while a revert is running is linked to the entry it
-- undoes (revert_change sets these three values for its own transaction only).
create or replace function public.change_log_mark_revert() returns trigger
language plpgsql set search_path = public as $$
declare v text := nullif(current_setting('app.reverting', true), '');
begin
  if v is not null and new.reverts is null
     and new.table_name || '.' || new.field = current_setting('app.reverting_what', true) then
    new.reverts := v::uuid;
    new.note := current_setting('app.revert_note', true);
  end if;
  return new;
end
$$;
create trigger change_log_mark_revert before insert on public.change_log
  for each row execute function public.change_log_mark_revert();

-- ---------------------------------------------------------------- history for the settings
-- A row trigger for tables whose screens save straight to the table. One
-- entry per changed field, with the old and the new value; an added or
-- removed row is one entry. Arguments: the key column(s), then the column(s)
-- that name the row for a person. Security definer: nobody writes the change
-- history directly.
create or replace function public.audit_row() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_keys text[] := string_to_array(tg_argv[0], ',');
  v_names text[] := string_to_array(coalesce(tg_argv[1], tg_argv[0]), ',');
  v_skip constant text[] := array['updated_at', 'updated_by', 'created_at', 'created_by', 'override_by',
                                  'override_note', 'issued_by'];
  v_key jsonb;
  v_label text;
  v_id uuid;
  v_note text;
  k text;
begin
  select jsonb_object_agg(c, v_row -> c) into v_key from unnest(v_keys) c;
  select string_agg(v_row ->> c, ' · ') into v_label from unnest(v_names) c where v_row ->> c is not null;
  -- a target row is known by its case
  if v_row ? 'case_id' then
    v_label := concat_ws(' · ', (select case_ref from cases where id = (v_row ->> 'case_id')::uuid), v_label);
  end if;
  v_id := case when (v_row ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (v_row ->> 'id')::uuid
               else md5(tg_table_name || ':' || v_key::text)::uuid end;
  v_note := coalesce(nullif(btrim(coalesce(v_row ->> 'override_note', '')), ''), 'Saved on its screen');

  if tg_op = 'INSERT' then
    insert into change_log (table_name, record_id, record_label, record_key, field, old_value, new_value, note, changed_by)
    values (tg_table_name, v_id, v_label, v_key, '(added)', null, v_label, v_note, auth.uid());
  elsif tg_op = 'DELETE' then
    insert into change_log (table_name, record_id, record_label, record_key, field, old_value, new_value, note, changed_by)
    values (tg_table_name, v_id, v_label, v_key, '(removed)', v_label, null, v_note, auth.uid());
  else
    for k in select key from jsonb_each(v_new)
             where not (key = any (v_skip)) and v_new -> key is distinct from v_old -> key
    loop
      insert into change_log (table_name, record_id, record_label, record_key, field, old_value, new_value, note, changed_by)
      values (tg_table_name, v_id, v_label, v_key, k, public.audit_text(v_old -> k), public.audit_text(v_new -> k), v_note, auth.uid());
    end loop;
  end if;
  return null;
end
$$;
revoke execute on function public.audit_row() from public, anon, authenticated;

create trigger teams_audit after insert or update or delete on public.teams
  for each row execute function public.audit_row('id', 'name');
create trigger app_settings_audit after insert or update or delete on public.app_settings
  for each row execute function public.audit_row('key');
create trigger monthly_finance_audit after insert or update or delete on public.monthly_finance
  for each row execute function public.audit_row('month,stream');
create trigger monthly_sales_targets_audit after insert or update or delete on public.monthly_sales_targets
  for each row execute function public.audit_row('month,stream');
create trigger monthly_gross_profit_audit after insert or update or delete on public.monthly_gross_profit
  for each row execute function public.audit_row('month');
create trigger mail_settings_audit after update on public.mail_settings
  for each row execute function public.audit_row('id');
create trigger email_templates_audit after update on public.email_templates
  for each row execute function public.audit_row('kind');
create trigger project_managers_audit after insert or update or delete on public.project_managers
  for each row execute function public.audit_row('id', 'name');
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.audit_row('id', 'email');
create trigger holidays_audit after insert or update or delete on public.holidays
  for each row execute function public.audit_row('day');
-- targets: only a figure changed by hand (generating a month writes hundreds of rows)
create trigger case_targets_audit after update of override_pct on public.case_targets
  for each row when (old.override_pct is distinct from new.override_pct)
  execute function public.audit_row('month,generation,case_id', 'month');
create trigger contractor_targets_audit after update of override_pct on public.contractor_targets
  for each row when (old.override_pct is distinct from new.override_pct)
  execute function public.audit_row('month,generation,agreement_id', 'month');

-- ---------------------------------------------------------------- may this entry be reverted?
-- A change of one field, on a record the tool can find again, that is not
-- part of a flow with its own undo (holds, assignments, a case added) and
-- does not move other fields with it (category / fee type).
create or replace function public.change_is_revertable(l public.change_log) returns boolean
language sql stable set search_path = public as $$
  select (
       (l.table_name = 'cases' and l.field = any (array[
          'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
          'client_name', 'unit_code', 'quotation_id', 'invoice_date', 'service', 'sector', 'unit_type',
          'stream', 'record_class', 'status', 'scope_of_work', 'zone', 'invoice_paid_on', 'actual_start',
          'contractual_duration_days', 'duration_days', 'revised_finish', 'contractual_revised_finish',
          'actual_finish', 'ew_expected_finish', 'client_email', 'planned_start_set', 'planned_finish_set',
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
$$;
revoke execute on function public.change_is_revertable(public.change_log) from public, anon;

-- ---------------------------------------------------------------- revert one change
-- Puts the old value back through the same rule that made the change, with a
-- note, and only if the field still holds the value that change gave it: a
-- later change is never overwritten. Admin only. Returns the new entry's id.
create or replace function public.revert_change(p_change_id uuid, p_note text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  l change_log%rowtype;
  v_same boolean;
  v_now text;
  v_type text;
  v_tab text;
  v_where text;
  v_new uuid;
  v_json jsonb;
  v_again constant text := 'It has been changed again since (it is now %s). Revert the later change first, or change it by hand.';
begin
  if not public.is_admin() then
    raise exception 'Only an admin can revert a change.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  select * into l from change_log where id = p_change_id;
  if not found then raise exception 'That change is not in the history.' using errcode = 'P0002'; end if;
  if exists (select 1 from change_log r where r.reverts = l.id) then
    raise exception 'That change has already been reverted.' using errcode = '23514';
  end if;
  if not public.change_is_revertable(l) then
    raise exception 'That kind of change cannot be reverted here. Change it by hand on its own screen.' using errcode = '23514';
  end if;

  perform set_config('app.reverting', l.id::text, true);
  perform set_config('app.reverting_what', l.table_name || '.' || l.field, true);
  perform set_config('app.revert_note', 'Reverted: ' || btrim(p_note), true);

  if l.table_name in ('cases', 'case_financials', 'units') then
    v_tab := l.table_name;
    select format_type(a.atttypid, a.atttypmod) into v_type from pg_attribute a
    where a.attrelid = ('public.' || v_tab)::regclass and a.attname = l.field and not a.attisdropped;
    if v_type is null then raise exception 'That field no longer exists.' using errcode = '23514'; end if;
    execute format('select %I is not distinct from $2::%s, %I::text from public.%I where %I = $1',
                   l.field, v_type, l.field, v_tab, case when v_tab = 'case_financials' then 'case_id' else 'id' end)
      into v_same, v_now using l.record_id, l.new_value;
    if v_same is null then raise exception 'That record no longer exists.' using errcode = 'P0002'; end if;
    if not v_same then
      raise exception '%', format(v_again, coalesce(left(v_now, 60), 'empty')) using errcode = '23514';
    end if;
    if v_tab = 'units' and l.field in ('client_name', 'client_emails') then
      perform public.set_unit_client(
        l.record_id,
        case when l.field = 'client_name' then l.old_value else (select client_name from units where id = l.record_id) end,
        case when l.field = 'client_emails' then l.old_value else (select client_emails from units where id = l.record_id) end,
        'Reverted: ' || btrim(p_note));
    elsif v_tab = 'units' then
      perform public.admin_update_unit_field(l.record_id, l.field, l.old_value, 'Reverted: ' || btrim(p_note));
    else
      perform public.admin_update_case_field(l.record_id, l.field, l.old_value, 'Reverted: ' || btrim(p_note));
    end if;

  else
    -- a settings table: found again by its recorded key; its own trigger
    -- writes the new entry
    select string_agg(format('%I::text = %L', key, value), ' and ') into v_where
    from jsonb_each_text(l.record_key);
    select format_type(a.atttypid, a.atttypmod) into v_type from pg_attribute a
    where a.attrelid = ('public.' || quote_ident(l.table_name))::regclass and a.attname = l.field and not a.attisdropped;
    if v_type is null then raise exception 'That field no longer exists.' using errcode = '23514'; end if;
    execute format('select true, public.audit_text(to_jsonb(t) -> %L) from public.%I t where %s',
                   l.field, l.table_name, v_where) into v_same, v_now;
    if v_same is null then raise exception 'That record no longer exists.' using errcode = 'P0002'; end if;
    if v_now is distinct from l.new_value then
      raise exception '%', format(v_again, coalesce(left(v_now, 60), 'empty')) using errcode = '23514';
    end if;
    if v_type = 'jsonb' or v_type like '%[]' then
      begin
        v_json := l.old_value::jsonb;
      exception when others then
        v_json := to_jsonb(l.old_value);
      end;
      execute format('update public.%I t set %I = (jsonb_populate_record(null::public.%I, jsonb_build_object(%L, $1))).%I where %s',
                     l.table_name, l.field, l.table_name, l.field, l.field, v_where) using v_json;
    else
      execute format('update public.%I t set %I = $1::%s where %s', l.table_name, l.field, v_type, v_where)
        using l.old_value;
    end if;
  end if;

  perform set_config('app.reverting', '', true);
  select id into v_new from change_log where reverts = l.id limit 1;
  if v_new is null then
    raise exception 'Nothing was changed: the old value could not be put back.' using errcode = '23514';
  end if;
  return v_new;
end
$$;
revoke execute on function public.revert_change(uuid, text) from public, anon;
grant execute on function public.revert_change(uuid, text) to authenticated;

-- ---------------------------------------------------------------- the activity log
-- Everything the tool records, newest first, for admins: field changes,
-- settings, progress entries, assignments, requests, file imports, client
-- emails, updates and newsletters sent. Filters are all optional.
create or replace function public.activity_log(
  p_from date default null, p_to date default null, p_person uuid default null,
  p_kind text default null, p_q text default null, p_limit integer default 100, p_offset integer default 0
) returns table (
  at timestamptz, kind text, who_id uuid, who text, subject text, case_id uuid, unit_id uuid, area text,
  field text, old_value text, new_value text, note text, change_id uuid,
  revertable boolean, reverted boolean, is_revert boolean, total bigint
)
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can read the activity log.' using errcode = '42501';
  end if;
  return query
  with ev as (
    select l.changed_at as at,
           case when l.table_name in ('cases', 'case_financials', 'units', 'case_log') then 'change' else 'setting' end as kind,
           l.changed_by as who_id,
           coalesce(c.case_ref || ' · ' || c.unit_code, u.unit_code, l.record_label, l.table_name) as subject,
           c.id as case_id, u.id as unit_id, l.table_name as area,
           l.field, l.old_value, l.new_value, l.note, l.id as change_id
    from change_log l
    left join cases c on l.table_name in ('cases', 'case_financials') and c.id = l.record_id
    left join units u on l.table_name = 'units' and u.id = l.record_id
    union all
    select p.entered_at, 'progress', p.entered_by, c.case_ref || ' · ' || c.unit_code, c.id, null, 'poc_updates',
           'poc', null, p.poc::text, coalesce(p.reason, case when p.source <> 'manual' then 'Source: ' || p.source end), null
    from poc_updates p join cases c on c.id = p.case_id
    union all
    select a.created_at, 'assignment', a.created_by, c.case_ref || ' · ' || c.unit_code, c.id, null, 'assignments',
           case when a.assignment_type = 'current' then 'assigned' else 'assigned_' || a.assignment_type::text end,
           null, pm.name, a.note, null
    from assignments a join cases c on c.id = a.case_id join project_managers pm on pm.id = a.pm_id
    where not a.inferred
    union all
    select r.requested_at, 'request', r.requested_by, c.case_ref || ' · ' || c.unit_code, c.id, null, 'case_requests',
           r.kind, null, coalesce(r.new_date::text, 'asked'), r.reason, null
    from case_requests r join cases c on c.id = r.case_id
    union all
    select r.decided_at, 'request', r.decided_by, c.case_ref || ' · ' || c.unit_code, c.id, null, 'case_requests',
           r.kind, 'asked', r.status, r.decision_note, null
    from case_requests r join cases c on c.id = r.case_id
    where r.decided_at is not null
    union all
    select b.uploaded_at, 'import', b.uploaded_by, b.file_name, null, null, 'import_batches',
           b.report_type, null,
           format('%s added, %s changed, %s rejected', coalesce(b.rows_added, 0), coalesce(b.rows_changed, 0), coalesce(b.rows_rejected, 0)),
           b.finance_system, null
    from import_batches b
    union all
    select i.uploaded_at, 'import', i.uploaded_by, i.file_name, null, null, 'unit_imports',
           i.source, null,
           format('%s units added, %s changed', coalesce(i.units_added, 0), coalesce(i.units_changed, 0)),
           case when i.applied_at is null then 'Checked only, not applied' end, null
    from unit_imports i
    union all
    select f.uploaded_at, 'import', f.uploaded_by, f.file_name, null, null, 'finance_uploads',
           f.finance_system, null, format('%s rows', coalesce(f.row_count, 0)), null, null
    from finance_uploads f
    union all
    select e.marked_at, 'email', e.marked_by, e.unit_code, e.case_ids[1], null, 'client_emails',
           e.kind, null, 'marked sent', e.sent_to, null
    from client_emails e
    union all
    select e.undone_at, 'email', e.undone_by, e.unit_code, e.case_ids[1], null, 'client_emails',
           e.kind, 'marked sent', 'undone', e.undo_note, null
    from client_emails e where e.undone_at is not null
    union all
    select g.created_at, 'update', g.created_by, coalesce(c.case_ref || ' · ', '') || g.unit_code, g.case_id, null, 'case_log',
           g.kind, null, g.logged_on::text, g.note, null
    from case_log g left join cases c on c.id = g.case_id
    union all
    select s.sent_at, 'newsletter', s.sent_by, u.unit_code, null, u.id, 'edition_units',
           'newsletter', null, 'marked sent', null, null
    from edition_units s join units u on u.id = s.unit_id
    where s.sent_at is not null
  ),
  hit as (
    select e.* from ev e
    where (p_from is null or e.at >= p_from)
      and (p_to is null or e.at < p_to + 1)
      and (p_person is null or e.who_id = p_person)
      and (p_kind is null or e.kind = p_kind)
      and (p_q is null or btrim(p_q) = '' or e.subject ilike '%' || btrim(p_q) || '%'
           or e.field ilike '%' || btrim(p_q) || '%')
  ),
  page as (
    select h.*, count(*) over () as total from hit h
    order by h.at desc, h.change_id
    limit least(greatest(coalesce(p_limit, 100), 1), 500) offset greatest(coalesce(p_offset, 0), 0)
  )
  select g.at, g.kind, g.who_id, coalesce(nullif(pr.full_name, ''), pr.email), g.subject, g.case_id, g.unit_id, g.area,
         g.field, g.old_value, g.new_value, g.note, g.change_id,
         coalesce(public.change_is_revertable(l), false),
         exists (select 1 from change_log r where r.reverts = g.change_id),
         l.reverts is not null,
         g.total
  from page g
  left join profiles pr on pr.id = g.who_id
  left join change_log l on l.id = g.change_id
  order by g.at desc, g.change_id;
end
$$;
revoke execute on function public.activity_log(date, date, uuid, text, text, integer, integer) from public, anon;
grant execute on function public.activity_log(date, date, uuid, text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------- a fix found on the way
-- Changing a unit field by hand failed ("malformed array literal"): the field
-- name was added to the list of hand-edited fields without saying it is text.
-- Same rule as 0007, with that one cast.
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
  execute format('update units set %I = $1::%s, manually_edited_fields = array(select distinct unnest(manually_edited_fields || %L::text)) where id = $2',
                 p_field, v_type, p_field) using p_value, p_unit_id;
  perform public.write_change('units', p_unit_id, p_field, v_old, p_value, p_note);
end
$$;

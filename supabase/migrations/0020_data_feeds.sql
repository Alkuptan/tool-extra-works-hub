-- Data feeds for other teams (docs/SPEC.md → thing 19). A team reads a table
-- as CSV from a link carrying its key (Excel Power Query / Power BI "From
-- Web"). The key is shown once; only its SHA-256 fingerprint is stored. The
-- CSV is built here, in one statement, so the web server only passes it on.

create table public.data_feed_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 2 and 80),
  key_hash text not null unique,
  -- monthly finance figures are only in links made with this ticked
  include_finance boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id),
  last_used_at timestamptz,
  uses integer not null default 0
);
alter table public.data_feed_keys enable row level security;
create policy data_feed_keys_admin_select on public.data_feed_keys
  for select using ((select public.is_admin()));

-- ---------------------------------------------------------------- admin: create / revoke
create or replace function public.create_feed_key(p_label text, p_include_finance boolean)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_key text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can create data feed links.' using errcode = '42501';
  end if;
  if p_label is null or char_length(btrim(p_label)) < 2 then
    raise exception 'Name the team or use (2 characters at least).' using errcode = '23514';
  end if;
  insert into data_feed_keys (label, key_hash, include_finance)
  values (btrim(p_label), encode(extensions.digest(v_key, 'sha256'), 'hex'), coalesce(p_include_finance, false))
  returning id into v_id;
  -- the only time the key itself is seen
  return jsonb_build_object('id', v_id, 'key', v_key);
end $$;

create or replace function public.revoke_feed_key(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can revoke data feed links.' using errcode = '42501';
  end if;
  update data_feed_keys set revoked_at = now(), revoked_by = auth.uid()
   where id = p_id and revoked_at is null;
  if not found then raise exception 'That link is not active.' using errcode = 'P0002'; end if;
end $$;

-- ---------------------------------------------------------------- CSV
create or replace function public.csv_cell(p_value text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_value is null then ''
    when p_value ~ '[",\r\n]' then '"' || replace(p_value, '"', '""') || '"'
    else p_value
  end
$$;

-- Every field goes through csv_cell(), which turns a blank into an empty
-- cell: concat_ws() drops NULL arguments, which shifted the columns.
-- The table as CSV (header + rows) for a valid key, or null for a wrong or
-- revoked key. Called by the feed link without a sign-in.
create or replace function public.feed_csv(p_key text, p_table text)
returns text
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_feed data_feed_keys%rowtype;
  v_csv text;
begin
  if p_key is null or char_length(p_key) < 32 then return null; end if;
  select * into v_feed from data_feed_keys
   where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex') and revoked_at is null;
  if not found then return null; end if;
  update data_feed_keys set last_used_at = now(), uses = uses + 1 where id = v_feed.id;

  if p_table = 'cases' then
    select 'case_ref,finance_system,invoice_id,quotation_id,invoice_date,invoice_paid_on,unit_code,zone,sector,stream,'
        || 'category,fee_type,record_class,status,scope_of_work,service,pm_names,contractor,amount_before_vat_egp,'
        || 'total_incl_vat_egp,agreement_value_egp,poc_current,poc_week_start,backlog_egp,actual_start,planned_start,'
        || 'planned_finish,contract_finish,revised_finish,contractual_revised_finish,max_planned,max_contractual,'
        || 'target_today,pm_target_today,delayed_days,contractual_index,project_index,bd_window_start,bd_window_end,'
        || 'bd_target_today,bd_status,schedule_status,actual_finish,hold_reason'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(o.case_ref), csv_cell(o.finance_system), csv_cell(o.invoice_id::text), csv_cell(o.quotation_id::text),
             csv_cell(o.invoice_date::text), csv_cell(o.invoice_paid_on::text), csv_cell(o.unit_code), csv_cell(o.zone), csv_cell(o.sector),
             csv_cell(o.stream::text), csv_cell(o.category::text), coalesce(o.fee_type::text, ''), csv_cell(o.record_class::text), csv_cell(o.status::text),
             csv_cell(o.scope_of_work), csv_cell(o.service), csv_cell(o.pm_names), csv_cell(o.contractor),
             coalesce(o.amount_before_vat_egp::text, ''), coalesce(o.total_incl_vat_egp::text, ''),
             coalesce(o.agreement_value_egp::text, ''), coalesce(o.poc_current::text, ''),
             coalesce(o.poc_week_start::text, ''), coalesce(o.backlog_egp::text, ''), coalesce(o.actual_start::text, ''),
             coalesce(o.planned_start::text, ''), coalesce(o.planned_finish::text, ''),
             coalesce(o.contract_finish::text, ''), coalesce(o.revised_finish::text, ''),
             coalesce(o.contractual_revised_finish::text, ''), coalesce(o.max_planned::text, ''),
             coalesce(o.max_contractual::text, ''), coalesce(round(o.target_today, 4)::text, ''),
             coalesce(round(o.pm_target_today, 4)::text, ''), coalesce(round(o.delayed_days)::text, ''),
             coalesce(o.contractual_index, ''), coalesce(o.project_index, ''), coalesce(o.bd_window_start::text, ''),
             coalesce(o.bd_window_end::text, ''), coalesce(round(o.bd_target_today, 4)::text, ''),
             coalesce(o.bd_status, ''), coalesce(o.schedule_status, ''), coalesce(o.actual_finish::text, ''),
             csv_cell(o.hold_reason)), E'\n' order by o.finance_system, o.invoice_id), '')
      into v_csv
      from case_overview o
     where o.record_class <> 'historic';

  elsif p_table = 'pm_targets' then
    select 'month,case_ref,unit_code,stream,scope,pm_names,current_poc,target_points,target_egp'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(t.month::text), csv_cell(t.case_ref), csv_cell(t.unit_code), csv_cell(t.stream::text), csv_cell(t.scope),
             csv_cell(t.pm_names), csv_cell(t.current_poc::text), csv_cell(round(t.final_pct, 4)::text), csv_cell(round(t.final_egp, 2)::text)),
             E'\n' order by t.month, t.case_ref), '')
      into v_csv
      from month_targets t
     where t.month_status = 'issued';

  elsif p_table = 'contractor_targets' then
    select 'month,agreement,finance_system,contractor,site_engineer,unit_code,case_ref,scope,value_egp,'
        || 'progress_at_start,target_progress,progress_now,target_egp,achieved_egp'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(t.month::text), csv_cell(t.agreement_ref), csv_cell(t.finance_system), csv_cell(t.contractor),
             csv_cell(t.site_engineer), csv_cell(t.unit_code), csv_cell(t.case_ref), csv_cell(t.scope),
             csv_cell(round(t.value_egp, 2)::text), csv_cell(t.current_poc::text), csv_cell(round(t.final_pct, 4)::text),
             csv_cell(t.progress_now::text), csv_cell(round(t.target_egp, 2)::text), csv_cell(round(t.achieved_egp, 2)::text)),
             E'\n' order by t.month, t.contractor, t.site_engineer, t.unit_code, t.agreement_ref), '')
      into v_csv
      from contractor_month_targets t
     where t.month_status = 'issued';

  elsif p_table = 'units' then
    select 'unit_code,project,built_up_area,contract_date,delivery_date,grace_period,readiness_date,'
        || 'snag_start_date,handover_notice_date,handover_date,sales_status,pm_status,cr_status,status'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(u.unit_code), csv_cell(u.project), coalesce(u.built_up_area::text, ''),
             coalesce(u.contract_date::text, ''), coalesce(u.delivery_date::text, ''),
             coalesce(u.grace_period::text, ''), coalesce(u.readiness_date::text, ''),
             coalesce(u.snag_start_date::text, ''), coalesce(u.handover_notice_date::text, ''),
             coalesce(u.handover_date::text, ''), csv_cell(u.sales_status), csv_cell(u.pm_status),
             csv_cell(u.cr_status), csv_cell(u.status)), E'\n' order by u.unit_code), '')
      into v_csv
      from units u;

  elsif p_table = 'monthly_figures' then
    if not v_feed.include_finance then return null; end if;
    with months as (
      select month, stream from monthly_finance
      union select month, stream from monthly_sales_targets
    )
    select 'month,stream,sales_target,revenue,revenue_target,deferred,total_revenue,total_cogs'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(m.month::text), csv_cell(m.stream::text), coalesce(s.sales_target::text, ''), coalesce(f.revenue::text, ''),
             coalesce(f.revenue_target::text, ''), coalesce(f.deferred::text, ''),
             coalesce(g.revenue::text, ''), coalesce(g.cogs::text, '')),
             E'\n' order by m.month, m.stream), '')
      into v_csv
      from months m
      left join monthly_finance f on f.month = m.month and f.stream = m.stream
      left join monthly_sales_targets s on s.month = m.month and s.stream = m.stream
      left join monthly_gross_profit g on g.month = m.month;

  elsif p_table = 'product_counts' then
    if not v_feed.include_finance then return null; end if;
    select 'month,product,studied,paid'
        || coalesce(E'\n' || string_agg(concat_ws(',',
             csv_cell(p.month::text), csv_cell(p.product), coalesce(p.studied::text, ''), coalesce(p.paid::text, '')),
             E'\n' order by p.month, p.product), '')
      into v_csv
      from monthly_product_counts p;

  else
    return null;
  end if;
  return v_csv;
end $$;

revoke execute on function public.create_feed_key(text, boolean) from public, anon;
revoke execute on function public.revoke_feed_key(uuid) from public, anon;
revoke execute on function public.feed_csv(text, text) from public;
revoke execute on function public.csv_cell(text) from public, anon;
grant execute on function public.create_feed_key(text, boolean) to authenticated, service_role;
grant execute on function public.revoke_feed_key(uuid) to authenticated, service_role;
-- the feed link calls this without a sign-in; it checks the key itself
grant execute on function public.feed_csv(text, text) to anon, authenticated, service_role;
grant execute on function public.csv_cell(text) to authenticated, service_role;

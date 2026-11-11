-- Roadmap item 4: finance deferred and the finance-versus-PM comparison
-- (docs/SPEC.md → thing 10). The files are parsed in the admin's browser; the
-- rows arrive here through import_finance(). Admins see the figures; viewers
-- only when an admin switches it on; PMs never.

-- ---------------------------------------------------------------- settings
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy app_settings_select on public.app_settings
  for select using (auth.uid() is not null);
create policy app_settings_admin_update on public.app_settings
  for update using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (key, value) values ('finance_visible_to_viewers', 'false');

-- Who may read finance figures: admins; viewers when the switch is on.
create or replace function public.sees_finance() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from profiles p
    where p.id = auth.uid() and p.is_active
      and (p.role = 'admin'
           or (p.role = 'member'
               and coalesce((select value = 'true'::jsonb from app_settings
                             where key = 'finance_visible_to_viewers'), false)))
  )
$$;

-- ---------------------------------------------------------------- uploads
create table public.finance_uploads (
  id uuid primary key default gen_random_uuid(),
  finance_system text not null check (finance_system in ('GS', 'RE')),
  file_name text not null,
  as_of date not null,
  row_count integer not null,
  total_amount numeric not null,
  total_remaining numeric not null,
  uploaded_by uuid references public.profiles (id),
  uploaded_at timestamptz not null default clock_timestamp()
);
alter table public.finance_uploads enable row level security;
create policy finance_uploads_select on public.finance_uploads
  for select using ((select public.sees_finance()));

-- One row per invoice (GS) or quotation (RE). VAT-inclusive amounts.
create table public.finance_rows (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references public.finance_uploads (id) on delete cascade,
  finance_system text not null check (finance_system in ('GS', 'RE')),
  key_id bigint not null,
  amount numeric not null,
  remaining numeric not null,
  finance_poc numeric,
  unit_code text,
  client_name text,
  invoice_date date,
  unique (upload_id, key_id)
);
alter table public.finance_rows enable row level security;
create index finance_rows_key_idx on public.finance_rows (finance_system, key_id);
create policy finance_rows_select on public.finance_rows
  for select using ((select public.sees_finance()));

-- ---------------------------------------------------------------- writing
create or replace function public.import_finance(
  p_system text, p_file_name text, p_as_of date, p_rows jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can upload finance files.' using errcode = '42501';
  end if;
  if p_system not in ('GS', 'RE') then
    raise exception 'Unknown finance system.' using errcode = '23514';
  end if;
  if p_as_of is null then
    raise exception 'Give the month the file is as of.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'The file has no rows.' using errcode = '23514';
  end if;
  insert into finance_uploads (finance_system, file_name, as_of, row_count, total_amount, total_remaining, uploaded_by)
  select p_system, p_file_name, p_as_of, count(*),
         sum((r ->> 'amount')::numeric), sum((r ->> 'remaining')::numeric), auth.uid()
  from jsonb_array_elements(p_rows) r
  returning id into v_id;
  insert into finance_rows (upload_id, finance_system, key_id, amount, remaining, finance_poc,
                            unit_code, client_name, invoice_date)
  select v_id, p_system, (r ->> 'key')::bigint, (r ->> 'amount')::numeric, (r ->> 'remaining')::numeric,
         -- GS gives no POC: it is implied by what remains
         coalesce((r ->> 'poc')::numeric,
                  case when (r ->> 'amount')::numeric > 0
                       then 1 - (r ->> 'remaining')::numeric / (r ->> 'amount')::numeric end),
         nullif(btrim(r ->> 'unit'), ''), nullif(btrim(r ->> 'client'), ''),
         nullif(r ->> 'date', '')::date
  from jsonb_array_elements(p_rows) r;
  return v_id;
exception when unique_violation then
  raise exception 'The file lists the same invoice or quotation twice.' using errcode = '23514';
end $$;

create or replace function public.set_finance_for_viewers(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  update app_settings set value = to_jsonb(p_on), updated_by = auth.uid(), updated_at = now()
  where key = 'finance_visible_to_viewers';
end $$;

-- ---------------------------------------------------------------- reading
-- The latest upload of each system.
create view public.finance_latest
with (security_invoker = true) as
select r.*, u.as_of, u.file_name
from public.finance_rows r
join public.finance_uploads u on u.id = r.upload_id
where u.id in (
  select distinct on (finance_system) id from public.finance_uploads
  order by finance_system, as_of desc, uploaded_at desc
);

-- Finance against the PM, one row per finance line. GS matches the case by
-- invoice; RE by quotation (the largest invoice on it when there are several).
create view public.finance_comparison
with (security_invoker = true) as
with matched as (
  select f.*,
         c.id as case_id, c.case_ref, c.status, c.record_class,
         -- fees have nothing to deliver and a completed case is done, whether or
         -- not progress was ever typed for them
         case when c.category = 'fees' or c.status = 'completed' then 1
              else coalesce(lp.poc, 0) end as pm_poc,
         n.case_count
  from public.finance_latest f
  left join lateral (
    select x.* from public.cases x
    where x.finance_system = f.finance_system
      and case when f.finance_system = 'GS' then x.invoice_id = f.key_id else x.quotation_id = f.key_id end
    order by x.total_incl_vat_egp desc nulls last, x.invoice_id desc
    limit 1
  ) c on true
  left join lateral (
    select count(*)::integer as case_count from public.cases x
    where x.finance_system = f.finance_system
      and case when f.finance_system = 'GS' then x.invoice_id = f.key_id else x.quotation_id = f.key_id end
  ) n on true
  left join lateral (
    select p.poc from public.poc_updates p where p.case_id = c.id
    order by p.entered_at desc limit 1
  ) lp on true
)
select m.finance_system, m.key_id, m.as_of, m.file_name, m.amount, m.remaining as finance_deferred,
       m.finance_poc, m.unit_code, m.client_name,
       m.case_id, m.case_ref, m.case_count, m.status, m.record_class, m.pm_poc,
       (1 - m.pm_poc) * m.amount as pm_deferred,
       m.remaining - (1 - m.pm_poc) * m.amount as difference,
       m.case_id is not null as in_register,
       m.case_id is not null and (m.status = 'completed' or m.pm_poc >= 1) and m.remaining > 0.5
         as completed_but_deferred,
       m.case_id is not null and m.finance_poc - m.pm_poc > 0.05 as finance_ahead,
       m.case_id is null as not_in_register,
       m.case_id is not null and m.status in ('void', 'cancelled') and m.remaining > 0.5 as void_but_deferred
from matched m;

revoke execute on function public.sees_finance() from public, anon;
grant execute on function public.sees_finance() to authenticated, service_role;
revoke execute on function public.import_finance(text, text, date, jsonb) from public, anon;
grant execute on function public.import_finance(text, text, date, jsonb) to authenticated;
revoke execute on function public.set_finance_for_viewers(boolean) from public, anon;
grant execute on function public.set_finance_for_viewers(boolean) to authenticated;

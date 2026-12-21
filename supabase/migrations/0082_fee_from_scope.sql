-- Plan 083 (owner 2026-12-21): a works case whose scope is set to a fee
-- (Land Utilization, ...) becomes a fees case by itself: it leaves the works
-- lists and no longer waits for a PM. Until now the admin had to change the
-- Category box as well.
--
-- Only the scopes that are a fee by name, written whole: "Storage Room" or
-- "Design works" stay works. Only while no progress is recorded on the case.
-- Loads run by scripts (no signed-in person) are left alone, as elsewhere.

create function public.fee_type_of_scope(p_scope text) returns public.fee_type
language sql immutable set search_path = '' as $$
  select case
    when s ~ '^land utili[sz]ation( fees?)?$' then 'land_utilization'
    when s ~ '^storage fees?$' then 'storage'
    when s ~ '^violation( fees?)?$' then 'violation'
    when s ~ '^admin(istrative)? fees?$' then 'admin'
    when s ~ '^design(ing)? fees?$' then 'design'
    else null
  end::public.fee_type
  from (select lower(regexp_replace(btrim(coalesce(p_scope, '')), '\s+', ' ', 'g')) as s) t
$$;

create function public.case_fee_from_scope() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_fee public.fee_type;
begin
  if auth.uid() is null
     or new.scope_of_work is not distinct from old.scope_of_work
     or new.category <> 'works' or new.record_class = 'historic' then
    return new;
  end if;
  v_fee := public.fee_type_of_scope(new.scope_of_work);
  if v_fee is null
     or exists (select 1 from poc_updates p where p.case_id = new.id and p.poc > 0) then
    return new;
  end if;
  -- category, fee type and status move together, as when the admin sets Category to Fees
  new.category := 'fees';
  new.fee_type := v_fee;
  new.status := 'fees';
  insert into change_log (table_name, record_id, record_label, field, old_value, new_value, note, changed_by)
  values ('cases', new.id, new.case_ref, 'category', 'works', 'fees',
          'The scope was set to a fee (' || btrim(new.scope_of_work) || '): the case became a fees case.',
          auth.uid());
  return new;
end $$;
revoke execute on function public.case_fee_from_scope() from public, anon, authenticated;

create trigger cases_fee_from_scope before update of scope_of_work on public.cases
  for each row execute function public.case_fee_from_scope();

-- The cases already waiting like that: a fee by scope, still a works case,
-- nobody on it and no progress.
with fixed as (
  update public.cases c
  set category = 'fees', fee_type = public.fee_type_of_scope(c.scope_of_work), status = 'fees'
  where c.category = 'works' and c.record_class <> 'historic'
    and c.status = 'unassigned'
    and public.fee_type_of_scope(c.scope_of_work) is not null
    and not exists (select 1 from public.poc_updates p where p.case_id = c.id)
    and not exists (select 1 from public.assignments a where a.case_id = c.id and a.to_date is null)
  returning c.id, c.case_ref, c.scope_of_work
)
insert into public.change_log (table_name, record_id, record_label, field, old_value, new_value, note)
select 'cases', id, case_ref, 'category', 'works', 'fees',
       'The scope is a fee (' || btrim(scope_of_work) || '): the case became a fees case (plan 083).'
from fixed;

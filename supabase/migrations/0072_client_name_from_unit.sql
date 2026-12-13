-- Plan 062 step 5 (owner, 2026-12-13): a case that comes in with no client
-- name takes the name of the unit's other cases, when those agree on one
-- name. A standing rule, after the same fill was made once by hand for the
-- open cases.
--
-- Added to the rule that fills the paid date and the zone (0068): it runs on
-- a new case and when its unit (or invoice date, zone, sector) is written.
-- A unit's client set on Units still wins (cases_take_unit_client runs after
-- this trigger). Historic records are left as they are; cases of one unit that
-- carry different names give nothing.

create or replace function public.case_fill_from_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_names text[];
begin
  if new.record_class = 'historic' then return new; end if;
  if new.invoice_paid_on is null and new.invoice_date is not null then
    new.invoice_paid_on := new.invoice_date;
  end if;
  if nullif(btrim(coalesce(new.zone, '')), '') is null then
    if nullif(btrim(coalesce(new.sector, '')), '') is not null then
      new.zone := btrim(new.sector);
    elsif new.unit_code is not null then
      new.zone := (
        select c.zone from cases c
        where c.unit_code = new.unit_code and c.id <> new.id
          and nullif(btrim(coalesce(c.zone, '')), '') is not null
        order by c.created_at desc
        limit 1);
    end if;
  end if;
  if nullif(btrim(coalesce(new.client_name, '')), '') is null and new.unit_code is not null then
    -- the names the unit's other cases carry, compared without case and spacing
    select array_agg(n.name) into v_names
    from (select distinct on (lower(regexp_replace(btrim(c.client_name), '\s+', ' ', 'g')))
                 btrim(c.client_name) as name
          from cases c
          where c.unit_code = new.unit_code and c.id <> new.id
            and nullif(btrim(coalesce(c.client_name, '')), '') is not null
          order by lower(regexp_replace(btrim(c.client_name), '\s+', ' ', 'g')), c.created_at desc) n;
    if cardinality(v_names) = 1 then
      new.client_name := v_names[1];
    end if;
  end if;
  return new;
end
$$;

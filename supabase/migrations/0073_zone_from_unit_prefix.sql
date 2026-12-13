-- Plan 063 (owner, 2026-12-13): iGouna's Invoice Summary has no Sector column,
-- so a case that comes in through it has no zone unless the unit already has
-- a case. Added to the rule of 0068 / 0072: such a case takes the zone that
-- the cases of units with the same letters in front of their code carry
-- (NB-058 -> the NB units' zone), when at least 10 of them carry a zone and
-- 95% or more of those agree on one (compared without case and spacing).
-- Nothing is given when the neighbours are split between zones.
-- The cases already in are not touched: six were set by hand on the owner's
-- word, two wait for the owner's answer.

create or replace function public.case_fill_from_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_names text[];
  v_prefix text;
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
      if new.zone is null then
        -- the unit is new to the register: the zone its neighbours carry
        v_prefix := upper(substring(btrim(new.unit_code) from '^[A-Za-z]+'));
        if v_prefix is not null then
          new.zone := (
            select z.zone
            from (select mode() within group (order by btrim(c.zone)) as zone,
                         count(*) as n,
                         count(distinct lower(regexp_replace(btrim(c.zone), '\s+', ' ', 'g'))) as kinds
                  from cases c
                  where upper(substring(btrim(c.unit_code) from '^[A-Za-z]+')) = v_prefix
                    and c.id <> new.id
                    and nullif(btrim(coalesce(c.zone, '')), '') is not null) z
            where z.n >= 10 and (
              z.kinds = 1 or
              (select count(*) from cases c
               where upper(substring(btrim(c.unit_code) from '^[A-Za-z]+')) = v_prefix
                 and c.id <> new.id
                 and lower(regexp_replace(btrim(c.zone), '\s+', ' ', 'g'))
                   = lower(regexp_replace(z.zone, '\s+', ' ', 'g'))) >= 0.95 * z.n));
        end if;
      end if;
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

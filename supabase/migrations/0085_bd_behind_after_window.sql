-- A Before Delivery case whose window has ended and which is not finished is
-- Behind (owner, 2026-12-22). Until now "Behind" was "below target by more
-- than 14 days of the window", and a case whose first progress came after its
-- window had ended has a window of no days: it could never be behind and
-- read On track with the unit's date passed (RE-1667: 10%, window end 27
-- September, first progress 20 December). After the window's end there is no
-- tolerance left: anything short of 100% is behind. At risk for handover
-- still comes first.
create or replace function public.bd_status(
  p_status public.case_status, p_poc numeric, p_start date, p_end date, p_target numeric,
  p_today date, p_readiness date, p_revised date
) returns text
language sql immutable set search_path = public as $$
  select case
    when p_start is null or p_end is null then null
    when p_status = 'completed' or p_poc >= 1 then 'completed'
    when p_status = 'hold' then 'hold'
    when p_status in ('cancelled', 'void') then 'cancelled'
    when p_today < p_start and coalesce(p_poc, 0) = 0 then 'not_due'
    when p_readiness is not null and p_readiness < greatest(p_revised, p_end) then 'at_risk'
    when p_today > p_end then 'behind'
    when p_poc - p_target > 0.15 then 'ahead'
    when (p_target - p_poc) * greatest(p_end - p_start, 0) > 14 then 'behind'
    else 'on_track'
  end
$$;

-- The saved figures carry the status: work the running Before Delivery cases
-- out again (only those can change; marking every case would send the lists
-- to the slow read until the job caught up).
select public.case_figures_mark(
  array(select id from public.cases
        where stream = 'before_delivery' and status not in ('completed', 'cancelled', 'void')),
  null);

-- Speed (the owner, 2026-12-07: the cases list and opening a case are the
-- slowest). case_overview is a large view: asked through the API, the database
-- spent about 90 ms of every read only planning it, before reading anything.
-- These two functions read the same view with the same rules for who sees
-- what (security invoker: the caller's row-level security applies), but keep
-- their plan on the connection, so only the first call on a connection plans.
-- Measured on the local copy: one case 155 ms -> 30 ms; a page of 100 cases
-- 275 ms -> 140 ms.

create function public.case_overview_one(p_id uuid)
returns setof public.case_overview
language plpgsql stable security invoker
set search_path = public
set plan_cache_mode = force_generic_plan
as $$
begin
  return query select * from public.case_overview where id = p_id;
end
$$;

create function public.case_overview_many(p_ids uuid[])
returns setof public.case_overview
language plpgsql stable security invoker
set search_path = public
set plan_cache_mode = force_generic_plan
as $$
begin
  return query select * from public.case_overview where id = any (p_ids);
end
$$;

revoke execute on function public.case_overview_one(uuid) from public, anon;
grant execute on function public.case_overview_one(uuid) to authenticated, service_role;
revoke execute on function public.case_overview_many(uuid[]) from public, anon;
grant execute on function public.case_overview_many(uuid[]) to authenticated, service_role;

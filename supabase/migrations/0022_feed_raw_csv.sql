-- Data feeds returned as plain CSV (docs/SPEC.md thing 19, DECISIONS 0033).
-- A function whose result type is the domain "text/csv" is answered by the
-- database's web layer as raw CSV (PostgREST media type handlers), so the web
-- server passes the text straight on instead of unpacking ~1.6 MB of JSON,
-- which used 0.2–0.5 s of its processing time (the free plan allows 10 ms).
--
-- A wrong or revoked key raises P0002 (not found).

create domain public."text/csv" as text;

create or replace function public.feed_csv_raw(p_key text, p_table text)
returns public."text/csv"
language plpgsql security definer
set search_path = public
as $$
declare v text;
begin
  v := public.feed_csv(p_key, p_table);
  if v is null then
    raise exception 'Unknown table or link, or the link was revoked.' using errcode = 'P0002';
  end if;
  return v;
end $$;

create or replace function public.feed_cases_part_raw(p_key text, p_part integer)
returns public."text/csv"
language plpgsql security definer
set search_path = public
as $$
declare v text;
begin
  v := public.feed_cases_part(p_key, p_part);
  if v is null then
    raise exception 'Unknown link, or the link was revoked.' using errcode = 'P0002';
  end if;
  return v;
end $$;

revoke execute on function public.feed_csv_raw(text, text) from public;
revoke execute on function public.feed_cases_part_raw(text, integer) from public;
-- the feed link calls these without a sign-in; the key is checked inside
grant execute on function public.feed_csv_raw(text, text) to anon, authenticated, service_role;
grant execute on function public.feed_cases_part_raw(text, integer) to anon, authenticated, service_role;

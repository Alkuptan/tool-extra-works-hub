-- A case is Completed the day its progress reaches 100% (the owner,
-- 2026-12-07), with that day as its actual finish. This replaces the rule of
-- 0015 that left it In progress, "awaiting handover", until the handover email
-- was marked sent.
--
-- The handover email is still owed: cases.completed_by_progress_on remembers
-- that the case was completed by its progress, and the email shows as due
-- until it is marked sent. Marking it sent stores the completion date the PM
-- confirms (and the DLP end), as before.

alter table public.cases add column completed_by_progress_on date;
comment on column public.cases.completed_by_progress_on is
  'The day the case was completed by reaching 100% progress; its handover email is due until marked sent.';

-- ---------------------------------------------------------------- recording progress
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
  v_today date := public.schedule_today();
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
  values (p_case_id, public.week_start_of(v_today), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc >= 1 and v_case.status in ('not_started', 'in_progress') then
    -- finished: Completed today; the handover email stays due
    update cases
       set status = 'completed',
           actual_start = coalesce(actual_start, v_today),
           actual_finish = coalesce(actual_finish, v_today),
           completed_by_progress_on = v_today
     where id = p_case_id;
    perform public.write_change('cases', p_case_id, 'status', v_case.status::text, 'completed',
                                'Progress reached 100%');
  elsif p_poc > 0 and v_case.status = 'not_started' then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, v_today) where id = p_case_id;
  elsif p_poc > 0 and p_poc < 1 and v_case.status = 'completed' then
    update cases set status = 'in_progress', actual_finish = null, dlp_end = null,
                     completed_by_progress_on = null
     where id = p_case_id;
    -- its handover will be due again when the case is back at 100%
    update client_emails
       set undone_at = now(), undone_by = auth.uid(),
           undo_note = 'Progress lowered after the handover: ' || coalesce(btrim(p_reason), '')
     where kind = 'handover' and undone_at is null and p_case_id = any (case_ids);
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;

-- ---------------------------------------------------------------- marking the handover sent
-- As in 0015; a case already Completed by its progress keeps its status (no
-- second "completed" line in the log) and takes the confirmed completion date.
create or replace function public.mark_email_sent(
  p_kind text, p_case_ids uuid[], p_sent_to text, p_key_points text[],
  p_completion date, p_attachment text, p_sent_on date
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_case uuid;
  v_unit text;
  v_dlp date;
  v_old public.case_status;
begin
  if p_kind not in ('welcome', 'handover') then
    raise exception 'Unknown email.' using errcode = '23514';
  end if;
  if p_case_ids is null or cardinality(p_case_ids) = 0 then
    raise exception 'Choose the case.' using errcode = '23514';
  end if;
  foreach v_case in array p_case_ids loop
    if not (public.is_admin() or public.holds_case(v_case)) then
      raise exception 'You can only mark emails on your own cases.' using errcode = '42501';
    end if;
  end loop;
  if (select count(distinct unit_code) from cases where id = any (p_case_ids)) <> 1
     or (select count(*) from cases where id = any (p_case_ids)) <> cardinality(p_case_ids) then
    raise exception 'One email covers cases on a single unit.' using errcode = '23514';
  end if;
  if p_sent_on is null or p_sent_on > public.schedule_today() then
    raise exception 'Choose the day it was sent, today or earlier.' using errcode = '23514';
  end if;
  if exists (select 1 from client_emails e where e.kind = p_kind and e.undone_at is null
             and e.case_ids && p_case_ids) then
    raise exception 'This email is already marked sent for one of these cases.' using errcode = '23514';
  end if;
  select unit_code into v_unit from cases where id = p_case_ids[1];

  if p_kind = 'handover' then
    if p_completion is null then
      raise exception 'Give the completion date.' using errcode = '23514';
    end if;
    if exists (select 1 from case_overview o where o.id = any (p_case_ids) and coalesce(o.poc_current, 0) < 1) then
      raise exception 'Every case in a handover must be at 100%%.' using errcode = '23514';
    end if;
    v_dlp := (p_completion + interval '12 months')::date;
    foreach v_case in array p_case_ids loop
      select status into v_old from cases where id = v_case for update;
      update cases set status = 'completed', actual_finish = p_completion, dlp_end = v_dlp where id = v_case;
      if v_old is distinct from 'completed' then
        perform public.write_change('cases', v_case, 'status', v_old::text, 'completed', 'Handover email sent');
      end if;
    end loop;
  end if;

  insert into client_emails (kind, case_ids, unit_code, sent_to, key_points, completion_date, dlp_end,
                             attachment_path, sent_on, marked_by)
  values (p_kind, p_case_ids, v_unit, nullif(btrim(coalesce(p_sent_to, '')), ''), p_key_points,
          p_completion, v_dlp, p_attachment, p_sent_on, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- undoing a handover marked by mistake
-- A case still at 100% stays Completed (that is the rule now): its finish
-- goes back to the day it reached 100% and the email is due again. A case
-- below 100% goes back to In progress, as before.
create or replace function public.undo_email_sent(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare e client_emails%rowtype; v_case uuid; v_poc numeric; v_reached date;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can undo this.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  select * into e from client_emails where id = p_id and undone_at is null for update;
  if not found then raise exception 'That email is not marked sent.' using errcode = 'P0002'; end if;
  update client_emails set undone_at = now(), undone_by = auth.uid(), undo_note = btrim(p_note) where id = p_id;
  if e.kind = 'handover' then
    foreach v_case in array e.case_ids loop
      select poc into v_poc from poc_updates where case_id = v_case order by entered_at desc limit 1;
      if coalesce(v_poc, 0) >= 1 then
        select (min(entered_at) at time zone 'Africa/Cairo')::date into v_reached
          from poc_updates where case_id = v_case and poc >= 1;
        update cases
           set actual_finish = v_reached, dlp_end = null,
               completed_by_progress_on = coalesce(completed_by_progress_on, v_reached)
         where id = v_case and status = 'completed';
      else
        update cases set status = 'in_progress', actual_finish = null, dlp_end = null
        where id = v_case and status = 'completed';
        if found then
          perform public.write_change('cases', v_case, 'status', 'completed', 'in_progress', btrim(p_note));
        end if;
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------- what is due
-- case_email_status as in 0042; the handover is also due on a case Completed
-- by its progress (the older Completed cases, closed before this rule, are
-- not asked for one).
create or replace view public.case_email_status
with (security_invoker = true) as
with tracked as (
  select (value #>> '{}')::date as since from public.app_settings where key = 'emails_tracked_from'
),
reached as (
  select p.case_id, (min(p.entered_at) at time zone 'Africa/Cairo')::date as reached_on
  from public.poc_updates p where p.poc >= 1 group by p.case_id
),
cur as (
  select a.case_id, max(a.from_date) as assigned_on
  from public.assignments a where a.to_date is null and a.assignment_type = 'current'
  group by a.case_id
),
base as (
  select c.id as case_id, c.case_ref, c.unit_code, c.client_name, c.client_email, c.status, c.stream,
         coalesce(c.scope_of_work, c.service) as scope, c.quotation_id, cp.pm_names, cp.pm_ids,
         lp.poc as poc_current, cur.assigned_on, r.reached_on,
         c.completed_by_progress_on is not null as by_progress
  from public.cases c
  left join public.case_current_pms cp on cp.case_id = c.id
  left join lateral (
    select p.poc from public.poc_updates p where p.case_id = c.id order by p.entered_at desc limit 1
  ) lp on true
  left join cur on cur.case_id = c.id
  left join reached r on r.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
)
select b.case_id, b.case_ref, b.unit_code, b.client_name, b.client_email, b.status, b.stream, b.scope,
       b.quotation_id, b.pm_names, b.pm_ids, b.poc_current, b.assigned_on, b.reached_on,
       k.kind,
       s.id as email_id, s.sent_on, s.marked_by,
       case when s.id is not null then 'sent' else 'due' end as email_state,
       case when s.id is null then
         public.schedule_today() - case k.kind when 'welcome' then b.assigned_on else b.reached_on end
       end as days_waiting
from base b
cross join (values ('welcome'), ('handover')) k(kind)
left join lateral (
  select e.id, e.sent_on, e.marked_by from public.client_emails e
  where e.kind = k.kind and e.undone_at is null and b.case_id = any (e.case_ids)
  order by e.marked_at desc limit 1
) s on true
where s.id is not null
   or (k.kind = 'welcome' and b.stream is distinct from 'before_delivery' and b.status = 'not_started'
       and b.assigned_on is not null
       and b.assigned_on >= (select since from tracked)
       and not exists (select 1 from public.assignments p
                       where p.case_id = b.case_id and p.assignment_type = 'previous'))
   or (k.kind = 'handover' and coalesce(b.poc_current, 0) >= 1
       and (b.status in ('in_progress', 'not_started') or (b.status = 'completed' and b.by_progress)));

-- ---------------------------------------------------------------- the cases already at 100%
-- Works cases still Not started / In progress at 100% become Completed, their
-- finish the day they reached 100%. Cases on hold are left to the hold flow.
with done as (
  select c.id, c.status as old_status, r.reached_on
  from public.cases c
  join lateral (
    select p.poc from public.poc_updates p where p.case_id = c.id order by p.entered_at desc limit 1
  ) lp on lp.poc >= 1
  join lateral (
    select (min(p.entered_at) at time zone 'Africa/Cairo')::date as reached_on
    from public.poc_updates p where p.case_id = c.id and p.poc >= 1
  ) r on true
  where c.category = 'works' and c.record_class <> 'historic'
    and c.status in ('not_started', 'in_progress')
), moved as (
  update public.cases c
     set status = 'completed',
         actual_start = coalesce(c.actual_start, d.reached_on),
         actual_finish = coalesce(c.actual_finish, d.reached_on),
         completed_by_progress_on = d.reached_on
    from done d where c.id = d.id
  returning c.id, d.old_status
)
insert into public.change_log (table_name, record_id, field, old_value, new_value, note)
select 'cases', m.id, 'status', m.old_status::text, 'completed', 'Progress reached 100%'
from moved m;

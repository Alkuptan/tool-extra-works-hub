-- Roadmap item 7 with the owner's additions: welcome and work-handover emails,
-- prepared by the tool, sent by the PM from Outlook, tracked here
-- (docs/SPEC.md → thing 15). A case now completes when its handover email is
-- marked sent, not when progress reaches 100%.

-- ---------------------------------------------------------------- cases
alter table public.cases add column dlp_end date;

-- Same as 0007, except that 100% no longer completes the case: it waits for
-- its handover email ("Awaiting handover").
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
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
  values (p_case_id, public.week_start_of(current_date), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc > 0 and v_case.status = 'not_started' then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, current_date) where id = p_case_id;
  elsif p_poc > 0 and p_poc < 1 and v_case.status = 'completed' then
    update cases set status = 'in_progress' where id = p_case_id;
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;

-- Same as 0007, except that only an admin sets Completed by hand; a PM's case
-- completes when its handover email is marked sent.
create or replace function public.pm_update_case(
  p_case_id uuid, p_status public.case_status, p_notes text, p_hold_reason text, p_action_required text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare v_old public.case_status;
begin
  if not (public.is_admin() or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select status into v_old from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if p_status is distinct from v_old then
    if not public.is_admin() and p_status = 'completed' then
      raise exception 'A case completes when its handover email is marked sent.' using errcode = '42501';
    end if;
    if not public.is_admin() and p_status not in ('not_started', 'in_progress', 'hold') then
      raise exception 'Only an admin can set that status.' using errcode = '42501';
    end if;
    if p_status = 'hold' and (p_hold_reason is null or char_length(btrim(p_hold_reason)) < 3) then
      raise exception 'A hold needs a reason.' using errcode = '23514';
    end if;
  end if;
  update cases set
    status = p_status,
    notes = nullif(btrim(coalesce(p_notes, '')), ''),
    hold_reason = nullif(btrim(coalesce(p_hold_reason, '')), ''),
    action_required = nullif(btrim(coalesce(p_action_required, '')), '')
  where id = p_case_id;
end
$$;

-- ---------------------------------------------------------------- templates
-- Bodies are plain text with **bold**, blank lines between paragraphs, and
-- fields in {{double braces}}; the app turns them into the email's HTML.
create table public.email_templates (
  kind text primary key check (kind in ('welcome', 'handover')),
  subject text not null,
  body text not null,
  cc text not null default '',
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.email_templates enable row level security;
create policy email_templates_select on public.email_templates
  for select using (auth.uid() is not null);
create policy email_templates_admin_update on public.email_templates
  for update using (public.is_admin()) with check (public.is_admin());

-- Default "key points" of the welcome email, per scope ('*' = any scope).
create table public.welcome_key_points (
  scope text primary key,
  points text[] not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.welcome_key_points enable row level security;
create policy welcome_key_points_select on public.welcome_key_points
  for select using (auth.uid() is not null);
create policy welcome_key_points_admin_insert on public.welcome_key_points
  for insert with check (public.is_admin());
create policy welcome_key_points_admin_update on public.welcome_key_points
  for update using (public.is_admin()) with check (public.is_admin());

-- The owner's current emails (screenshots in brief/data), as the first templates.
insert into public.email_templates (kind, subject, body) values
('welcome', '{{unit}} – {{scope}} – Welcome Mail',
'Dear {{client_name}},

Hope you are doing well.

This is {{pm_name}}, at Orascom Development - Town Team. It is a pleasure to welcome you, and I will be your point of contact throughout the construction phase of your unit **{{unit}}** Quotation No.**{{quotation}}** – {{scope}}.

We are currently in the mobilization phase, you will be promptly notified once works officially begin, followed by regular progress updates until final handover.

**Before commencement, we kindly ask you to note the following key points:**

{{key_points}}

At Orascom Development, we are fully committed to delivering your project to the highest standards, with a strong focus on quality and attention to detail.

Should you have any questions or need any assistance, please feel free to reach out at any time, I''ll be happy to support you.'),
('handover', 'Work Handover Confirmation – {{unit}} – [{{scope}}] | We Value Your Feedback',
'Dear {{client_name}},

Trust this email finds you well.

We are pleased to confirm that the works related to **[{{unit}}]** (**Quotation No. [{{quotation}}]**) have been successfully completed as of **[{{completion_date}}]**. This email serves as the official handover notification in line with our procedures.

👉 **We would truly value your opinion.**
Your experience matters to us, and we would greatly appreciate you taking **just 2 minutes** to complete the survey below. Your feedback directly supports us in improving the quality of service we deliver to you and all our clients:
**PM Survey:** {{survey_link}}
Once you open the link, you will find **"PM"** already written in the message box—simply press send to begin. The questions will appear one at a time for your convenience.
Please note that the **Defects Liability Period (DLP)** of the quoted scope of work has commenced from the handover date and will remain valid for **twelve (12) months**, until **[{{dlp_end}}]**. During this period, the Contractor will be responsible for rectifying any defects in accordance with the contract provisions.
Should you have any comments, concerns, or observations, please do not hesitate to contact us. We will address them promptly.
Thank you for your cooperation, your valuable time, and your continued trust.

Best regards,');

insert into public.welcome_key_points (scope, points) values
('*', array[
  'The unit will be treated as an active construction site. Please remove any items that may be affected, as any remaining belongings will be under the client''s responsibility.',
  'Restoration will be limited to areas within the approved scope of work.',
  'Any client-requested changes or work suspension may affect pricing and timeline; ODE reserves the right to take the necessary actions as the terms agreed.']);

insert into public.app_settings (key, value) values
  ('survey_link', to_jsonb('https://api.whatsapp.com/send/?phone=20216650&text=PM'::text)),
  -- welcome emails are tracked for assignments made from this day on
  ('emails_tracked_from', to_jsonb(current_date::text));
-- everyone signed in may read these two settings; the finance switch stays as it is
create or replace function public.set_survey_link(p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  if p_link is null or p_link !~ '^https?://' then
    raise exception 'Enter a link starting with https://.' using errcode = '23514';
  end if;
  update app_settings set value = to_jsonb(btrim(p_link)), updated_by = auth.uid(), updated_at = now()
  where key = 'survey_link';
end $$;

-- ---------------------------------------------------------------- emails sent
create table public.client_emails (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('welcome', 'handover')),
  case_ids uuid[] not null check (cardinality(case_ids) > 0),
  unit_code text,
  sent_to text,
  key_points text[],
  completion_date date,
  dlp_end date,
  attachment_path text,
  sent_on date not null,
  marked_by uuid references public.profiles (id),
  marked_at timestamptz not null default clock_timestamp(),
  undone_at timestamptz,
  undone_by uuid references public.profiles (id),
  undo_note text
);
alter table public.client_emails enable row level security;
create index client_emails_cases_idx on public.client_emails using gin (case_ids);
create policy client_emails_select on public.client_emails
  for select using (
    (select public.sees_all_cases())
    or exists (select 1 from unnest(case_ids) x where public.holds_case(x))
  );

-- Mark an email sent. For a handover this completes the case(s).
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
      perform public.write_change('cases', v_case, 'status', v_old::text, 'completed', 'Handover email sent');
    end loop;
  end if;

  insert into client_emails (kind, case_ids, unit_code, sent_to, key_points, completion_date, dlp_end,
                             attachment_path, sent_on, marked_by)
  values (p_kind, p_case_ids, v_unit, nullif(btrim(coalesce(p_sent_to, '')), ''), p_key_points,
          p_completion, v_dlp, p_attachment, p_sent_on, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- An admin undoes a mistaken "sent". A handover's cases go back to In progress.
create or replace function public.undo_email_sent(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare e client_emails%rowtype; v_case uuid;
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
      update cases set status = 'in_progress', actual_finish = null, dlp_end = null
      where id = v_case and status = 'completed';
      perform public.write_change('cases', v_case, 'status', 'completed', 'in_progress', btrim(p_note));
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------- what is due
-- One row per works case and email kind that is due or sent.
create view public.case_email_status
with (security_invoker = true) as
with tracked as (
  select (value #>> '{}')::date as since from public.app_settings where key = 'emails_tracked_from'
),
reached as (
  select p.case_id, min(p.entered_at)::date as reached_on
  from public.poc_updates p where p.poc >= 1 group by p.case_id
),
cur as (
  select a.case_id, max(a.from_date) as assigned_on
  from public.assignments a where a.to_date is null and a.assignment_type = 'current'
  group by a.case_id
),
base as (
  select c.id as case_id, c.case_ref, c.unit_code, c.client_name, c.client_email, c.status, c.stream,
         coalesce(c.scope_of_work, c.service) as scope, c.quotation_id, c.pm_names, c.pm_ids,
         c.poc_current, cur.assigned_on, r.reached_on
  from public.case_overview c
  left join cur on cur.case_id = c.id
  left join reached r on r.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
)
select b.*, k.kind,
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
   or (k.kind = 'welcome' and b.status = 'not_started' and b.assigned_on is not null
       and b.assigned_on >= (select since from tracked))
   or (k.kind = 'handover' and coalesce(b.poc_current, 0) >= 1 and b.status in ('in_progress', 'not_started'));

-- ---------------------------------------------------------------- handover files
insert into storage.buckets (id, name, public, file_size_limit)
values ('handover-files', 'handover-files', false, 26214400);
-- the path starts with the case id: <case id>/<file name>
create policy handover_files_read on storage.objects for select
  using (bucket_id = 'handover-files'
         and ((select public.sees_all_cases())
              or public.holds_case(nullif(split_part(name, '/', 1), '')::uuid)));
create policy handover_files_insert on storage.objects for insert
  with check (bucket_id = 'handover-files'
              and (public.is_admin() or public.holds_case(nullif(split_part(name, '/', 1), '')::uuid)));

revoke execute on function public.mark_email_sent(text, uuid[], text, text[], date, text, date) from public, anon;
grant execute on function public.mark_email_sent(text, uuid[], text, text[], date, text, date) to authenticated;
revoke execute on function public.undo_email_sent(uuid, text) from public, anon;
grant execute on function public.undo_email_sent(uuid, text) to authenticated;
revoke execute on function public.set_survey_link(text) from public, anon;
grant execute on function public.set_survey_link(text) to authenticated;

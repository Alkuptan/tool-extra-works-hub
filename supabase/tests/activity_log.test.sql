-- The activity log, reverting one change, and history for the settings
-- (0030, plan 021). Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/activity_log.test.sql
begin;

create or replace function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
end $$;
create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;
create or replace function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
declare v_rows integer;
begin
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  if p_sql ~* '^\s*(update|delete)' and v_rows = 0 then
    raise notice 'ok   % (no rows affected)', p_what;
    return;
  end if;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ad111111-0000-4000-8000-000000000001', 'al-admin@test.local', '{"full_name":"AL Admin"}'),
  ('ad111111-0000-4000-8000-000000000002', 'al-pm@test.local', '{"full_name":"AL PM"}'),
  ('ad111111-0000-4000-8000-000000000003', 'al-viewer@test.local', '{"full_name":"AL Viewer"}');
update public.profiles set role = 'admin' where id = 'ad111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'ad111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('ad222222-0000-4000-8000-000000000001', 'AL PM', 'ad111111-0000-4000-8000-000000000002');
insert into public.units (id, unit_code) values ('ad444444-0000-4000-8000-000000000001', 'ZZL-81');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, duration_days) values
  ('ad333333-0000-4000-8000-000000000001', 'GS', 990500001, 'ZZL-81', 'after_delivery', 'works', 'in_progress', 100000, 60);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('ad333333-0000-4000-8000-000000000001', 'ad222222-0000-4000-8000-000000000001', 'current', '2026-03-11');

select pg_temp.ok((select count(*) from change_log where table_name = 'profiles' and field = 'role'
                    and record_id = 'ad111111-0000-4000-8000-000000000001' and old_value = 'member' and new_value = 'admin') = 1,
  'a change of someone''s role is kept with the old and new value');
select pg_temp.ok((select count(*) from change_log where table_name = 'project_managers' and field = '(added)' and record_label = 'AL PM') = 1,
  'a project manager added is kept');

set local role authenticated;

-- ================= who may read and revert
select pg_temp.act_as('ad111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select * from activity_log()$$, 'a PM cannot read the activity log');
select pg_temp.act_as('ad111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select * from activity_log()$$, 'a viewer cannot read the activity log');
select pg_temp.refused($$insert into change_log (table_name, record_id, field, note) values ('cases', gen_random_uuid(), 'x', 'made up')$$,
  'nobody writes the change history directly');

-- ================= a case field: change, revert, and the refusals
select pg_temp.act_as('ad111111-0000-4000-8000-000000000001');
select admin_update_case_field('ad333333-0000-4000-8000-000000000001', 'duration_days', '90', 'client agreed 90 days');
create temp table al_ids (name text primary key, id uuid);
grant all on al_ids to authenticated;
insert into al_ids select 'dur', id from change_log
  where record_id = 'ad333333-0000-4000-8000-000000000001' and field = 'duration_days' and new_value = '90';

select pg_temp.act_as('ad111111-0000-4000-8000-000000000002');
select pg_temp.refused(format($$select revert_change(%L, 'trying it')$$, (select id from al_ids where name = 'dur')), 'a PM cannot revert a change');
select pg_temp.ok((select duration_days from cases where id = 'ad333333-0000-4000-8000-000000000001') = 90, 'and the value stayed');

select pg_temp.act_as('ad111111-0000-4000-8000-000000000001');
select pg_temp.refused(format($$select revert_change(%L, ' ')$$, (select id from al_ids where name = 'dur')), 'a revert needs a note');
select pg_temp.ok((select count(*) from activity_log(p_q => 'ZZL-81') where field = 'duration_days' and revertable and not reverted
                    and who = 'AL Admin' and kind = 'change' and case_id = 'ad333333-0000-4000-8000-000000000001') = 1,
  'the log shows the change, who made it, and that it can be reverted');

-- changed again afterwards: the earlier change can no longer be reverted
select admin_update_case_field('ad333333-0000-4000-8000-000000000001', 'duration_days', '120', 'extended again');
select pg_temp.refused(format($$select revert_change(%L, 'undo the first')$$, (select id from al_ids where name = 'dur')),
  'a change that was changed again since is not reverted');
select pg_temp.ok((select duration_days from cases where id = 'ad333333-0000-4000-8000-000000000001') = 120, 'the later value is untouched');

insert into al_ids select 'dur2', id from change_log
  where record_id = 'ad333333-0000-4000-8000-000000000001' and field = 'duration_days' and new_value = '120';
select revert_change((select id from al_ids where name = 'dur2'), 'typed by mistake');
select pg_temp.ok((select duration_days from cases where id = 'ad333333-0000-4000-8000-000000000001') = 90, 'reverting the latest change puts the old value back');
select pg_temp.ok((select count(*) from change_log where reverts = (select id from al_ids where name = 'dur2')
                    and old_value = '120' and new_value = '90' and note = 'Reverted: typed by mistake'
                    and changed_by = 'ad111111-0000-4000-8000-000000000001') = 1,
  'the revert is itself an entry, with its note, linked to what it undid');
select pg_temp.refused(format($$select revert_change(%L, 'again')$$, (select id from al_ids where name = 'dur2')), 'a change is reverted once only');
select pg_temp.ok((select reverted and not revertable from activity_log(p_q => 'ZZL-81') where change_id = (select id from al_ids where name = 'dur2')),
  'the log marks it as reverted');
select pg_temp.ok((select is_revert from activity_log(p_q => 'ZZL-81') where note = 'Reverted: typed by mistake'), 'and marks the revert itself');
-- now the first change is the current one again, so it can be reverted
select revert_change((select id from al_ids where name = 'dur'), 'back to the import');
select pg_temp.ok((select duration_days from cases where id = 'ad333333-0000-4000-8000-000000000001') = 60, 'once the later change is undone the earlier one can be');

-- a date typed one way and stored another still counts as unchanged
select admin_update_case_field('ad333333-0000-4000-8000-000000000001', 'amount_before_vat_egp', '150000', 'corrected amount');
insert into al_ids select 'amt', id from change_log
  where record_id = 'ad333333-0000-4000-8000-000000000001' and field = 'amount_before_vat_egp' and new_value = '150000';
select revert_change((select id from al_ids where name = 'amt'), 'was right before');
select pg_temp.ok((select amount_before_vat_egp from cases where id = 'ad333333-0000-4000-8000-000000000001') = 100000, 'an amount is reverted whatever its decimals');

-- flows with their own undo are not reverted here
select unassign_case('ad333333-0000-4000-8000-000000000001', 'left the team');
select pg_temp.ok((select not revertable from activity_log(p_q => 'ZZL-81') where field = 'pm' and area = 'cases'), 'an unassignment has no revert button');
select pg_temp.refused(format($$select revert_change(%L, 'undo it')$$, (select id from change_log where record_id = 'ad333333-0000-4000-8000-000000000001' and field = 'pm')),
  'and cannot be reverted by its id either');

-- ================= a unit and its client
select admin_update_unit_field('ad444444-0000-4000-8000-000000000001', 'delivery_date', '2026-12-01', 'from the contract');
select set_unit_client('ad444444-0000-4000-8000-000000000001', 'Client One', 'one@client.test', 'from the owner');
select set_unit_client('ad444444-0000-4000-8000-000000000001', 'Client Two', 'one@client.test', 'sold on');
select revert_change((select id from change_log where record_id = 'ad444444-0000-4000-8000-000000000001' and field = 'client_name' and new_value = 'Client Two'), 'sale fell through');
select pg_temp.ok((select client_name = 'Client One' and client_emails = 'one@client.test' from units where id = 'ad444444-0000-4000-8000-000000000001'),
  'a unit''s client name is reverted and its emails are left alone');
select revert_change((select id from change_log where record_id = 'ad444444-0000-4000-8000-000000000001' and field = 'delivery_date'), 'not confirmed');
select pg_temp.ok((select delivery_date is null from units where id = 'ad444444-0000-4000-8000-000000000001'), 'a unit date is reverted to empty');

-- ================= settings now keep their old values
insert into teams (id, name, leader_name, leader_email) values ('ad555555-0000-4000-8000-000000000001', 'AL Team', 'First Lead', 'first@test.local');
update teams set leader_name = 'Second Lead', leader_email = 'second@test.local' where id = 'ad555555-0000-4000-8000-000000000001';
select pg_temp.ok((select count(*) from activity_log(p_kind => 'setting', p_q => 'AL Team')
                    where area = 'teams' and field in ('leader_name', 'leader_email') and revertable and who = 'AL Admin') = 2,
  'a team leader change is in the log, field by field');
select revert_change((select id from change_log where table_name = 'teams' and field = 'leader_email' and new_value = 'second@test.local'), 'wrong address');
select pg_temp.ok((select leader_email = 'first@test.local' and leader_name = 'Second Lead' from teams where id = 'ad555555-0000-4000-8000-000000000001'),
  'reverting one field of a team leaves the other');

update app_settings set value = '["a@test.local","b@test.local"]' where key = 'email_cc';
insert into al_ids select 'cc', id from change_log where table_name = 'app_settings' and record_label = 'email_cc' and new_value like '%b@test.local%';
update app_settings set value = '["a@test.local"]' where key = 'email_cc';
select pg_temp.refused(format($$select revert_change(%L, 'undo')$$, (select id from al_ids where name = 'cc')), 'a CC list changed again is not reverted');
select revert_change((select id from change_log where table_name = 'app_settings' and record_label = 'email_cc' and new_value = '["a@test.local"]'), 'b is back');
select pg_temp.ok((select value = '["a@test.local","b@test.local"]'::jsonb from app_settings where key = 'email_cc'), 'the CC list is reverted as a list');

insert into monthly_finance (month, stream, revenue) values ('2031-01-01', 'after_delivery', 1000);
update monthly_finance set revenue = 2500 where month = '2031-01-01' and stream = 'after_delivery';
select pg_temp.ok((select old_value = '1000' and new_value = '2500' and subject like '2031-01-01%' from activity_log(p_kind => 'setting')
                    where area = 'monthly_finance' and field = 'revenue'), 'a monthly figure keeps its old value');
select revert_change((select id from change_log where table_name = 'monthly_finance' and field = 'revenue' and new_value = '2500'), 'finance sent a correction');
select pg_temp.ok((select revenue = 1000 from monthly_finance where month = '2031-01-01' and stream = 'after_delivery'), 'and can be reverted');

update mail_settings set subject_template = '{unit} update' where id;
select pg_temp.ok((select count(*) from change_log where table_name = 'mail_settings' and field = 'subject_template' and new_value = '{unit} update') = 1,
  'the newsletter email wording keeps its old value');
delete from teams where id = 'ad555555-0000-4000-8000-000000000001';
select pg_temp.ok((select not revertable from activity_log(p_kind => 'setting', p_q => 'AL Team') where field = '(removed)'), 'a removed team is logged; it is not revertable');

-- ================= other kinds and the filters
select record_poc('ad333333-0000-4000-8000-000000000001', 0.4, 'site visit');
select pg_temp.ok((select count(*) from activity_log(p_kind => 'progress', p_q => 'ZZL-81') where new_value::numeric = 0.4 and note = 'site visit') = 1,
  'a progress entry is in the log');
select pg_temp.ok((select count(*) from activity_log(p_person => 'ad111111-0000-4000-8000-000000000003')) = 0, 'filter by person: someone who did nothing has no entries');
select pg_temp.ok((select count(*) from activity_log(p_to => current_date - 1, p_q => 'ZZL-81')) = 0
              and (select count(*) from activity_log(p_from => current_date, p_q => 'ZZL-81')) > 5, 'filter by date');
select pg_temp.ok((select count(*) = 2 and min(total) > 2 from activity_log(p_q => 'ZZL-81', p_limit => 2)), 'the log comes a page at a time with the full count');

rollback;

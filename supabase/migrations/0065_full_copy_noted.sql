-- 0065_full_copy_noted
-- Plan 061 step 3: when the admin last downloaded a full copy of the data.
--
-- The full copy (Data feeds -> "Download a full copy") is the tool's only
-- backup and is made by hand. Nothing said when the last one was made, so a
-- month could pass unnoticed. The download now notes its day and who made it
-- in this setting; Data feeds shows it, and Due actions tells the admin when
-- it is a week old. No scheduled job is added: the copy is still made by a
-- person (the template keeps automatic backups for the hand-over).
--
-- A setting like the others: every signed-in person may read it, only an
-- admin changes it (the table's own rules), and its changes are kept by the
-- activity log's trigger. `null` = no full copy noted yet.
insert into public.app_settings (key, value)
values ('full_copy_last', 'null'::jsonb)
on conflict (key) do nothing;

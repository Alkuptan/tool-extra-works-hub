-- Adds the project_manager role on its own, ahead of the tables that use it.
-- Postgres will not let a new enum value be used in the transaction that adds
-- it, and each migration file runs in one transaction.
--
-- Three effective roles from three enum values:
--   admin           - everything
--   project_manager - only cases where they hold a current or shared assignment
--   member          - read-only; shown in the UI as "Viewer" (management team).
--                     This is what the new-user trigger hands out.
alter type public.app_role add value if not exists 'project_manager';

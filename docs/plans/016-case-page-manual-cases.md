# 016 — Case page rearranged; cases added by hand; newsletter → updates

Spec: `docs/SPEC.md` → thing 1 (added by hand, durations), thing 13
(newsletters), Screens 3, the role table. Asked by the owner 2026-11-15.

## Built

- `0025_manual_cases_and_newsletter_log.sql`
  - `admin_create_case(jsonb, note)`: admin only, note required, placeholder
    invoice numbers from 900,000,001 per finance system (advisory lock), the
    addition written to the change history. No new table.
  - `case_log.edition_unit_id` + trigger `edition_units_log_sent`: a
    newsletter marked sent inserts one "update" for the unit; un-marking it
    marks that entry removed. The existing "Mark sent" action is unchanged.
- Add a case: `/cases/new` (admin), button on All cases.
- Durations: `duration_days` (planned) joins `contractual_duration_days` in
  the fields an admin can change; the database function already allowed both.
- Case page: glance cards, Record progress, tabs (Details, Client emails,
  Updates and newsletter, History). Each tab reads only what it shows. The
  "Change a field (admin)" box is gone: an admin clicks the box itself
  (`EditableField`, same action and rules as before).
- Status colours: `statusTone` / `SCHEDULE_TONES` in `cases/labels.ts`, used
  on the case page, All cases and the schedule boxes.

## Permissions (three places)

- Database: `admin_create_case` refuses non-admins; `case_log` still has no
  insert policy (the trigger function is security definer).
- Code: `canCreateCase`, `requireRole("admin")` in `createCase`, the page
  guard on `/cases/new`.
- Spec: two rows in the role table.

## Tests

`supabase/tests/manual_cases.test.sql` (20 checks: who may add, what is
required, placeholders, duplicates, durations, the newsletter entry made,
not doubled, removed, made again, counted on the dashboard);
`tests/unit/cases-schema.test.ts`, `cases-permissions.test.ts`. Browser:
admin (cards, edit from a card, each tab, add a case, colours), viewer (no
edit, no add), PM (progress box, no edit, no margin).

## Read as (owner to confirm or change)

- "Client durations" = the contractual duration; the planned one is editable
  too.
- A typed invoice number cannot be changed afterwards from the page; a
  placeholder case is replaced by re-adding it with its real number.
- A running case shows status and schedule in one badge ("In progress ·
  Behind"); Before Delivery uses On track (cyan), At risk (red).

## Not now

- Editing the PM from its card (Assign stays a form on Details, because it
  has its own rules: shared, locked, note).
- Old newsletters already marked sent are not back-filled into the log.

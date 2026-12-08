# Plan 044 — the status follows the progress; one box for status, notes, hold and finish date

Asked by the owner, 2026-12-08: put status, notes, finish date and hold in one
box; let the PM move a case to and from Hold from the top Status card; make
Not started / In progress / Completed automatic from the progress (0%, above
0%, 100%); the only status anybody chooses is Hold on / off, "even the admins".

## Rule (migration 0051)

- `status_for_progress(poc)`: 0% Not started, above 0% In progress, 100%
  Completed.
- Trigger `cases_status_follows_progress` on `cases`: when a signed-in
  person's change would put a works, non-historic case into one of the three,
  the status is taken from the latest progress entry instead. Reaching
  Completed this way sets the actual start / finish and
  `completed_by_progress_on` as in plan 041.
- `record_poc`: as in 0049, plus an admin's correction to 0% gives Not started.
- `apply_hold` (resume): the case returns to the status its progress gives,
  not the one stored when the hold began.
- Left as they are: Hold (its own flow), the admin's Cancelled / VOID, loads
  run by scripts (no signed-in person: the planning sheets and imports keep the
  status they carry), and the cases already stored as Completed below 100%
  (11 on the live database, 8 of them legacy): nothing is rewritten.

## Screens

- Case page, Status card (`status-card.tsx`): opens the hold form for the PM /
  team leader (`pm_set_hold`) and the admin (`admin_case_change`, both dates
  move); the admin also sets Cancelled / VOID there, or reopens such a case.
- Status and schedule tab: one box "Status, notes and hold" (notes, hold
  reason, action required beside the hold and the finish-date forms, their
  history below) in place of two.
- The status box is gone from the notes form; the bulk sheet's Status column
  offers Cancelled / VOID only.

## Tests

`supabase/tests/status_follows_progress.test.sql` (19 checks); the three hold
tests now expect the progress-derived status after a hold.

## Not now

Rewriting the status of old cases to match their progress.

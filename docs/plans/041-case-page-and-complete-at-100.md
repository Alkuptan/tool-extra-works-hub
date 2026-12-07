# Plan 041 — a shorter case page; 100% completes the case

Asked by the owner, 2026-12-07: "the view for the pm inside the case are to
scroll down alot and not organized good, also if poc is 100% please make the
status completed and add the actual finish date".

## Rule (migration 0049)

- `record_poc`: saving 100% on a Not started / In progress case sets
  Completed, actual finish = today (actual start too if empty), writes the
  change log, and stamps `cases.completed_by_progress_on`.
- The handover email stays due: `case_email_status` also lists a Completed
  case with that stamp and no handover marked sent.
- `mark_email_sent`: unchanged, but no second "completed" log line.
- `undo_email_sent`: a case still at 100% stays Completed (finish = the day it
  reached 100%); below 100% it reopens as before.
- Lowering the progress (admin) reopens the case and clears the stamp.
- Cases already at 100% and still open are completed by the migration, dated
  the day they reached 100%. Cases on hold are left to the hold flow.

## Screen

- Case page: tabs Status and schedule (first) · Details and money · Client
  emails · Updates and newsletter · History. Each tab still reads only its own
  data, inside the page's one `Promise.all`.
- Record progress is one line instead of a card.

## Tests

`supabase/tests/emails.test.sql`, `register_rules.test.sql`; the tab names in
`tests/e2e/register.spec.ts`.

## Not now

Completing from a planning-sheet load (the sheet carries its own status);
closing a hold at 100%.

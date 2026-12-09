# Plan 045 — the cases list as the meeting list

Asked by the owner, 2026-12-09: sort and filter by behind schedule and
delayed (admin and PMs); add notes to a case from the list, logged, without
opening each case; export the filtered cases and their notes with a choice of
columns, to print for the team meeting; update the progress from the list as
admin too; filter by contractor.

## Database (migration 0052)

- `add_case_note(case, note)`: the admin, or whoever holds the case. Puts
  "[DD Mon YYYY · name] text" above the case's notes and writes the change to
  `change_log`. Refused on a historic case, for a PM on a legacy case (the
  existing guard), when empty, over 1,000 characters, or when the notes would
  pass 5,000.
- `list_case_contractors()`: the contractors on agreements the caller may
  read (RLS decides).
- No new table: the note lives in `cases.notes`, the one notes field the case
  page, the planning sheets and the newsletter already use.

## Screens

- Schedule buttons on the list (`sched=late` is behind + delayed); a late
  list sorts by delayed days, most first, until a heading is clicked. The
  schedule drop-down stays on the bulk sheet only.
- Contractor drop-down (list and bulk sheet).
- "Latest note" column, in the standard view, last: `note-add.tsx`.
- The admin gets the "Current progress" box at the end of the row.
- Export button: `export-cases.tsx` asks the action `exportCases` for the
  rows and builds the workbook in the browser (`export-columns.ts`).

## Tests

`supabase/tests/notes_from_list.test.sql` (11 checks);
`tests/unit/cases-export.test.ts`; a screen test for the buttons, a note and
the export.

## Not now

A separate table of notes with one row a note (dates and authors as fields):
worth it if the notes are to be filtered or reported on.

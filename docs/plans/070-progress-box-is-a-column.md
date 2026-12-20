# 070 — The progress box can be placed among the columns

**Asked (owner, 2026-12-20):** "i want the column to change poc in all cases
to be able to re arrange it where i want".

## Before

The box progress is typed in stood in a fixed last cell of each row (after a
PM's three figures of the month); the Columns menu could not move it.

## What changes

- A new column key `entry` ("Current progress") in `columns.ts` and
  `COLUMN_KEYS`. `placeEntry` gives it to whoever records progress (PM, admin):
  last unless their saved view places it, never first (the first column opens
  the case), never hidden. A viewer never has it, whatever a cookie says.
- A box left last is not kept as a choice (`columnsToKeep`), so the standard
  view still clears the cookie and nobody's saved view changes.
- A PM's Last progress / Target / Achieved stay at the end of the row: before
  the box while it is last (as today), after everything once it is moved
  (`splitForWork`, used by the headings, the totals row and `CaseRow`).
- No database change, no permission change (`record_poc` rules as before).

## Checks

Unit tests in `tests/unit/cases-schema.test.ts`; a screen test in
`tests/e2e/register.spec.ts`; on the test copy as PM, admin and viewer: moved,
saved a figure in the moved box, reopened, pushed to the front (stops at the
second place), Standard view.

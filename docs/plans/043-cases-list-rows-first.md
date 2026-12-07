# Plan 043 — the cases list shows its rows first

Asked by the owner, 2026-12-07, after plan 042: "it is still slow, make the
cases list faster".

## Measured on the live database (service key, network time taken off)

| Read                            | Before     | After                                           |
| ------------------------------- | ---------- | ----------------------------------------------- |
| Achieved this month, every case | 300–850 ms | only the cases with a progress entry this month |
| The month's targets, whole rows | ~250 ms    | three columns: ~60 ms                           |
| A page of 50 rows               | ~210 ms    | 25 rows first                                   |

The page itself is light for the browser (64 KB compressed, 1,800 elements).

## Changes

- A PM's totals (badges, totals row) and the emails-to-send box are started
  with the page and arrive after the rows, each in a `Suspense` boundary
  (`src/features/cases/components/pm-totals.tsx`). A row's own target is read
  for the rows shown only (`listMonthTargetsOfCases`).
- `listMonthGains` finds the cases with a progress entry since the month began
  and asks the month's figures for those alone; above 300 such cases (after a
  planning-sheet load) it reads all at once as before.
- The list opens with 25 rows; scrolling brings 50, then 50 more each time.

## Not now

Keeping the schedule figures of `case_overview` in a table instead of working
them out on every read: the remaining cost of the rows (about 4 ms a row). A
larger change, and a candidate for the handover.

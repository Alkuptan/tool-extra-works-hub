# Plan 048 — "Show more" reads only the next rows

Asked 2026-12-09, after plan 047: the cases list grew by reading the whole
longer list again at every step (25, then 75, then 125 rows…), so each step
down a long list cost the database more than the one before. With several
people in the same meeting list that is the heaviest read of the tool.

## What changes

- A step down the list asks for the next 50 rows only and puts them under the
  rows on screen. Nothing else on the page is read again (the filters, the
  totals, the menu numbers).
- The address still carries the length (`show=125`), written in the browser
  without asking the server. So after a save (a note, a progress figure), a
  reload, or a return from a case, the list comes back as long as it was.
  That one read is the whole list, as before.
- Nothing changes for the person: same rows, same order, same "Show more"
  button, same "Showing 75 of 320", same stop at 500 rows.

## How

- `listCases(filters, size, { offset, count: false })`: reads from a row on,
  without counting the list again.
- `moreCases` in `src/features/cases/actions.ts`: a read asked for by the
  screen, like the export (no API route; DECISIONS 0062). RLS decides the
  rows, as on the list. For a PM it brings the month's target and progress of
  those rows too.
- `case-row.tsx`: one row of the list, drawn by the page for the first rows
  and in the browser for the added ones. The role flags come from the server.
- `more-cases.tsx`: `CasesGrowth` holds the added rows, `MoreCaseRows` draws
  them, `GrowMarker` is the scroll marker and button, `ShownCount` the count.
  The page gives `CasesGrowth` a new key when it is read again, which drops
  the added rows (they are then in the page's own rows). A case is never
  shown twice if the list moved while it was read.
- `src/components/grow-on-scroll.tsx` is removed (nothing else used it).
- No database change.

## Measured (local copy, 6,035 cases, development mode)

| Step        | Before: whole list read | After: next 50 rows                 |
| ----------- | ----------------------- | ----------------------------------- |
| to 175 rows | 1.1–1.3 s               | about 0.7–1.5 s whatever the length |
| to 325 rows | 1.6–2.0 s               | same                                |
| to 475 rows | 1.9–2.5 s               | same                                |

The after figure includes the browser drawing the rows; the before figure is
the server's answer alone. Reaching 475 rows took ten whole-list reads adding
up to about 2,750 rows read; it now takes 475.

## Not now

- After a save the list is read whole once (the address has its length). A
  save could bring back its own row only.
- Storing each case's schedule figures (the largest gain left, plan 047).

## Tests

- unit: `moreCasesSchema` (start and size inside the list's limit).
- screen: the list grows with one request, no case twice, the count and the
  address follow, a reload comes back as long (skipped on a register shorter
  than one screenful, as the seeded one is).

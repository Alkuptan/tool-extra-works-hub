# Plan 042 — faster cases list and case page

Asked by the owner, 2026-12-07: "the cases list and opening a case are the
slowest".

## What was measured (local copy, production build, PM holding 601 cases)

- Reading one case from `case_overview` through the API: 190 ms, of which
  about 90 ms is the database planning the view, every time.
- The case page made two trips after the sign-in check: the case, then
  everything else.
- The PM's list reads seven things at once; together about 0.45 s of database
  work. No single one stands out; the page of rows is the largest (0.23 s).

## Changes

- Migration 0050: `case_overview_one(id)` and `case_overview_many(ids)` read
  the view with the caller's own read rules and keep their plan on the
  connection. One case 190 -> 45 ms; 100 rows 230 -> 165 ms.
- Case page: the case and everything that needs only its id are asked for
  together (the tab comes from the address). A second trip only for what needs
  the case's unit or invoice (admin's client box, finance, the unit log).
- Cases list: the rows' month progress no longer waits for every other read.
- `staleTimes.dynamic = 30`: a screen opened in the last 30 seconds comes back
  from the browser at once; a save in the tool clears it.

## Not now

A lean source for the PM's totals (three reads over all their cases); a
bigger database plan (handover item).

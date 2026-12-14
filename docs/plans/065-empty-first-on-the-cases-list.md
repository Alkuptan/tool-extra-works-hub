# 065 — The cases with an empty column, on top

Owner, 2026-12-14: "in the cases view i want to be able to see from the
columns the doesnt have data so that if there i can add them, for now if i
sort them up or down they dont be seen only randomly".

Sorting the cases list by a heading kept the cases with nothing in that
column at the very end, both ways, and the list grows 25–50 rows at a time:
they were never reached.

## What changes

- A **third click** on a heading of the cases list sorts A to Z with the
  cases that have nothing in that column **on top**. The heading says
  "empty first". A fourth click starts again (A to Z, blanks at the end).
- The address carries `dir=blank`; `listCases` orders with nulls first then.
  The first and second click behave as before.
- Every filter, the growing list and Download Excel follow it like any sort.

## Not now

- The other lists (sorted in the browser) keep blanks at the bottom.
- No database change, no new permission.

## Tests

- Unit: the filters accept `dir=blank`.
- Screen: the third click on Contractor marks the heading "empty first".

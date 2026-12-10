# Plan 050 — the unit's cases on a case page, the list as it was left, Targets enlarged

The owner, 2026-12-10: "is there a way to get to all the quotations from
inside the detail case … if I filter on the unit, get inside a case, done
with it, and then need to go back I get to the normal page and then need to
filter again"; then "make also the list inside the target page also the
enlarge way".

## Built

- **The unit's cases on a case page** (`UnitCases`, `listUnitCases`): under
  the title, one box per case of the unit the person may see (reference,
  quotation, scope, status, progress), this one marked. A click opens that
  case on the same tab. Hidden when the unit has one case. Read in the case
  page's second wave, with the other reads that need the unit.
- **The cases list as it was left** (`src/components/list-memory.tsx`): the
  list's page keeps what its address says (filters, sort, length) in the
  browser tab (`sessionStorage`). "Back to the list" on a case page (now also
  at the top) and the menu's All cases / My cases open that address. From the
  list itself the menu opens the plain list, and "Clear every filter" is
  under the filters. A convenience, not data: nothing is stored in the tool.
- **Targets**: the list sits in the same `Enlarge` as the cases list.

## Not changed

No database change, no permission change: the strip reads `case_overview`
under the person's own read rules (a PM sees their own cases of the unit).

## Not now

Contractor targets enlarged; the place in the list (scroll) on return: the
length comes back, the list opens at its top.

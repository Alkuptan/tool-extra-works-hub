# 088: the cases filters as tick lists

**Asked (2026-12-24):** "the cases filters are not good, it is not
sophisticated like in Excel, like if I want to filter out I cannot, one
selection only."

**Before.** Project, Contractor and PM were each a list to choose one value
from; Status and Schedule a row of buttons, one at a time. Nothing could be
left out.

**Now.** Status, Schedule, Project, Contractor and PM are tick lists
(`pick-filter.tsx`): every value with a box, a search on a long list, Select
all (of what the search found, as a spreadsheet does), Clear and OK. Closing
without OK changes nothing.

- The address keeps the choice as text (`picks.ts`): `a|b` only these, `!a|b`
  all but these; the shorter of the two is written, and "all but" keeps the
  values that turn up later. `none` is the cases with nothing in the column.
- An address saved before (one value, `status=open`, `sched=late`) reads as
  it did. The rows of buttons stay: one click, one value.
- `listCases` turns a pick into one condition (`pickCondition`); "all but"
  keeps the cases with an empty column unless `none` is left out too. The
  export, the rows added on scroll and Edit in bulk read the same filters.
- A PM's list still opens on the open cases; every box ticked there is
  `status=all`.

**Not changed.** No migration, no new read: the lists' values come in the
frame the page already reads. Legacy and the two dates stay as they are.

**Checked.** Twenty addresses against counts taken from the database on the
test copy; the lists worked in the browser as admin and as a PM, on a phone
width too.

**Not now.** Tick lists on Targets, Due actions and the other lists; a filter
on scope or unit type.

# 073 — Invoice paid on sorts latest first on the first click

**Asked (owner, 2026-12-21):** "when i click on the sort button column, on
the invoice paid on the first to sort from nearest to farthest like today to
yesterday and so on".

The first click on a cases-list heading sorted A to Z / oldest first, except
Delayed days. Invoice paid on now starts latest first too (`LARGEST_FIRST` in
the cases page). The cycle after it is unchanged: empty first, then oldest
first, then latest first again. Cases with no paid date stay at the bottom of
the latest-first list. No database change.

Checks: a screen test step in `tests/e2e/register.spec.ts`; tried on the test
copy.

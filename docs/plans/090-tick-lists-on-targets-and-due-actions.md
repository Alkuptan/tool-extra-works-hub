# 090: tick lists on Targets and Due actions

**Asked (2026-12-24):** after the cases list (plan 088): "yes add the tick
lists to targets and due actions."

**Targets and Contractor targets.** PM and Contractor are tick lists
(`TargetFilters`, shared by the two screens): several at once, or all but
some; "(No PM)" / "(No contractor)" are offered when some line has none.
Delivery (After / Before) stays a list of three and now applies at once: the
Show button is gone. The pages filter their lines with `pickAllows`: a case
of two PMs passes when one of them is ticked, and is left out when one of
them is left out. The cards, the totals and the Excel download follow, as
before.

**Due actions.** The PM filter is counted in the database, so `due_actions`
takes the pick itself (0087): `pick_allows(pick, value)` replaces its four
comparisons of the PM; the rules of the boxes are not touched. The tick list
stands above the row of PM buttons, which stay for one click on one PM. The
newsletters due follow the same pick.

**Shared.** `PickFilter` moved to `src/components/pick-filter.tsx` and the
text of a pick to `src/lib/picks.ts`: three features use them.

**Kept.** An address saved before, with one PM or one contractor, opens the
same list.

**Checked.** `due_actions.test.sql` (four new checks); on the test copy as the
admin, Targets with one PM left out, one PM alone and all (the three achieved
figures add up), Due actions with all, all but one PM, one PM (501 / 301 /
120 open cases, as the database counts them). Contractor targets has no lines
on the test copy: its filter is the same code as Targets and was not seen on
screen.

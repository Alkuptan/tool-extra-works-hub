# Plan 040 — Targets: start-of-month progress, Before Delivery by scope, reset, hold, review

Asked by the owner on 2026-12-07 ("the targets currently are not right").
Checked on live first: December was issued with Before Delivery targets of
EGP 180M against a requirement of 40M, because every open case took an even
slice. Their answers: inside the six months a pool / landscape case gets its
share even at 0%; outside them only once started; a late case owes all that is
left; a recalculation of an issued month shows to the PMs at once.

## Rules (migration 0046)

- **Start of month.** `poc_before(case, month)`: the target is worked out from
  the last progress dated before the 1st.
- **Before Delivery.** `bd_target_group(scope)`: `building` (extension, outdoor,
  interior, arch, BUA) — nothing at 0%, then the remainder over the months to
  Max Planned. `other` — measured to the unit's delivery date: inside six
  months an equal part, started or not; earlier only once started.
- **Held target.** `case_target_holds` (RLS: read with the case; written by
  `set_target_hold`, admin). A held case keeps a zero line.
- **Reset and recalculate.** `recalculate_targets(month, pm_ids)`: everyone (a
  new generation) or the chosen PMs' cases inside the current one.
  `assert_target_month_open` now allows an issued month until it ends.
- **Review.** `month_extra_progress(month)`: progress on cases with no target.

## Added the same day (migration 0047)

After the owner reset December: Before Delivery came to 130.7M against 40M.

- The requirement is the stream's total: dates above it are brought down in
  proportion (negative `raised_pct`); below it, raised as before.
- No target for a case with no PM.
- The RE team's Before Delivery cases: only with progress, from this month to
  the unit's delivery date.
- A built-area case at 0% gets nothing even when late.

## Screens

Targets: filters on top; cards follow them with target / achieved / difference;
"no target" rows; admin gets Reset and recalculate (all or chosen PMs) and a
Hold target / Release target button per case.

## Tests

`supabase/tests/targets_rules.test.sql` (every rule above, who may, the month
lock), the two older target tests updated, unit tests for the new schemas.

## Not now

- The scope groups are fixed in the database function, not a settings screen.
- Past months keep "progress now", not the progress at their own month end.
- Contractor targets are unchanged.

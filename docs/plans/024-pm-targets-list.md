# 024 — A PM sees their targets as a list

Spec: `docs/SPEC.md` (My targets). Asked by the owner 2026-12-03.

The permission was already there (role table: a PM sees monthly targets and
contractor targets of their own cases, once issued; RLS on `case_targets` and
`contractor_targets`). Only the screen was closed to PMs.

- `/targets` opens to project managers as "My targets": no admin card, no
  requirement or finance figures, no PM filter.
- New columns for everyone: Contractor target and Contractor now, from
  `contractor_month_targets` grouped by case (`contractorSideByCase`).
- Menu: Targets for every role. Help: a PM section.

No database change. Checked: unit test for the grouping; the PM screen test
opens My targets.

# 011 — Contractor targets

Owner's request (2026-11-12). Spec: `docs/SPEC.md` → thing 18.

## Decisions taken with the owner

- Per contractor agreement, as the "RSC … Targets" workbooks.
- Contractor progress comes from the contractors' invoices: the admin
  downloads a template from the tool, fills "Invoiced % to date", uploads it.
- November is loaded from the four workbooks as sent.

## Built

- `0018_contractor_targets.sql`: `agreements.site_engineer`;
  `agreement_progress` (append-only, the latest is current) and
  `contractor_progress_uploads`; views `contractor_agreements` (open
  agreements, value in EGP), `agreement_latest_progress`,
  `contractor_month_targets`; `contractor_progress_preview / _apply`;
  `contractor_target_months`, `contractor_targets` (generation pattern as
  0013); `generate_ / override_ / issue_contractor_targets`.
- Proposal = the PM's month-end target on the case (current + this month's
  target), never below what is invoiced; none → no increment. So the PM
  targets are generated first.
- Screen: Contractor targets (menu) — template download and upload with a
  preview (changes, unknown, lower than before), generate / change / issue,
  by contractor and by site engineer, Excel per site engineer. Agreements with
  nothing to add are hidden unless "show all". The case page shows each
  agreement's site engineer and invoiced progress (history on hover).
- `scripts/load-contractor-targets.ts`: November as sent (430 of 435 rows,
  283 targets, EGP 88.9M, equal to the workbooks' totals).

## Checked

`contractor_targets.test.sql` 26 checks plus the ten other SQL files; unit
tests; browser as admin (November view, template upload → preview → apply,
December generate and change a target, case page history).

## Not now

Contractor logins; reading the contractors' invoices from a finance system.

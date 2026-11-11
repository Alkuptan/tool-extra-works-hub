# 007 — Management dashboard, monthly figures, case log

Roadmap item 6. Spec: `docs/SPEC.md` → things 12–14, screens 14–15.

## Decisions taken with the owner (2026-11-12)

- Sales come from the register (invoices of the month, before VAT); only the
  sales target is typed.
- Updates sent, appreciations and escalations are a case log on the case page,
  with the Planning Dashboard history loaded once.
- History from the owner's current `Planning Dashboard.xlsx`.
- Finance tiles (revenue, deferred, COGS, gross profit) follow the finance
  switch.

## Built

- `0014_dashboard.sql`: `monthly_finance` (finance-visible),
  `monthly_sales_targets`, `monthly_gross_profit` (finance-visible),
  `monthly_product_counts`, `case_log` (+ `log_case_entry`,
  `remove_case_log_entry`, `seed_case_log`), `dashboard()` — one call returns
  everything a page shows for a stream and its filters.
- `scripts/load-dashboard-history.ts` (`pnpm load-dashboard[:local]`): reads
  the workbook's Dir, GP, Sheet1 and the two log tabs.
- Screens: Dashboard (two streams, six filters, charts drawn without a
  library), Monthly figures (admin), Updates and feedback card on the case.

## Workbook mapping (checked against its yearly totals)

Dir: first revenue and sales blocks = Before Delivery, second = After Delivery
(AD revenue 2024 648.8M, 2025 780.6M, 2026 799.8M = the sheet's year totals).
Deferred: first column After Delivery, second Before Delivery (Oct 2026 670.9M
and 1,030M, near finance's own 755.6M GS and 986.2M RE). The table below the
monthly rows (cumulative totals) is not read. Excel counts columns from the
first used one — the loader always counts from column A.

## Checked

`dashboard.test.sql` 18/18; every other SQL file (164); 78 unit tests; e2e;
build; browser: both streams, filters, charts, monthly figures save, the case
log (record, history shown).

## Data notes

111 of 201 historic appreciations/escalations matched a PM by name (the sheet
also used joint names such as "Assal & Sallam"); baselines and updates have no
PM in the sheet. Zones keep their spellings as typed in the register.

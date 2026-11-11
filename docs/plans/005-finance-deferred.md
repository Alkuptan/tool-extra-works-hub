# 005 — Finance deferred and comparison

Roadmap item 4. Spec: `docs/SPEC.md` → thing 10, screen 12, role table.

## Decisions taken with the owner (2026-11-12)

- Admins only for now, with a switch on the Finance screen to let viewers
  see the figures. PMs never. (Enforced by `sees_finance()` in RLS.)
- Finance ahead = finance's POC more than 5 points above the PM's.
- The VOID list also takes Cancelled.

## Built

- `0012_finance_deferred.sql`: `app_settings`, `sees_finance()`,
  `finance_uploads`, `finance_rows`, `import_finance()`,
  `set_finance_for_viewers()`, views `finance_latest`, `finance_comparison`.
- The workbook is read in the admin's browser with SheetJS
  (`src/features/finance/parse.ts`, dynamic import), so the library is not
  in the Worker bundle. The RE tab is found by its "E.WORK" prefix (the file
  calls it "E.WORK 2026").
- Finance screen (totals per system, four lists, upload, switch, history);
  Finance block on the case page; Finance in the menu only for those who may
  see it.

## Found on the way

- The finance screen read only 1,000 lines: the API caps a request at 1,000
  rows. It now reads in pages (`listFinanceComparison`).
- 385 of 487 "finance ahead" RE flags were fees, which never get progress.
  Fees and Completed cases now count as done on the PM side (DECISIONS 0015).

## Checked

Reader on the real files: GS 602 / EGP 755.6M, RE 1,635 / 294 open /
EGP 986.2M. `finance.test.sql` 17/17; earlier SQL 126/126; `pnpm verify` 67;
e2e 4/4; production build. Browser: both real files uploaded through the
screen; totals; a case's block; viewer with the switch on and off.

## Not now

Earlier months side by side (they are kept, not yet shown); OWEST deferred.

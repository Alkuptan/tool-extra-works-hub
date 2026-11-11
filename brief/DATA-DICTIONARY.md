# DATA-DICTIONARY.md — the files in `data/`

Built on 2026-11-11 from the iGouna reports and the planning workbooks. All
files are UTF-8 CSV with a header row. They contain client names and money:
**do not commit them to git.**

## Sources

| Source                                                                                   | Used for                                                           |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| iGouna Invoice Detail, Gouna Services, 2 Jan 2018 – 10 Nov 2026 (`MnInvDtlXrkRptN (9)`)  | GS cases                                                           |
| iGouna Invoice Detail, OD Real Estate, 16 Jul 2019 – 9 Nov 2026 (`MnInvDtlXrkRptN (10)`) | RE cases                                                           |
| iGouna Agreement Report, Gouna Services, from 2018 (`MnAgrXrkRpt (49)`)                  | GS agreements                                                      |
| iGouna Agreement Report, OD Real Estate, from 2019 (`MnAgrXrkRpt (50)`)                  | RE agreements                                                      |
| `Planning Extra Worls (AD).xlsm`, table `AD_Main` and sheet "Progress Update sheet"      | GS typed fields, PMs, 2026 POC                                     |
| `Planning Dashboard.xlsx`, table `AD_Data_Compiled`                                      | GS typed fields for 2024–2025 cases not in the current AD workbook |
| `Planning Extra Works (BD).xlsx`, table `Table1` and sheet "Progress Update sheet"       | RE typed fields, PMs, 2026 POC                                     |
| `Planning Extra Worls (AD).xlsm`, sheet "RE Status"                                      | Units                                                              |
| `AD Deferred as of Nov 01 2026.xlsx`, tab "GS Deferred"                                  | Finance remaining, used only to class backlog cases                |

## cases.csv — 12,160 rows, key `case_ref`

| Column                                                                                                                                              | Meaning                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `case_ref`                                                                                                                                          | `GS-<invoice>` or `RE-<invoice>`                                                                                                                                                           |
| `finance_system`                                                                                                                                    | `GS` = Gouna Services, `RE` = OD Real Estate                                                                                                                                               |
| `invoice_id`, `quotation_id`                                                                                                                        | iGouna serials within the finance system                                                                                                                                                   |
| `record_class`                                                                                                                                      | Active register (in the sheets) · Historic (GS, not in the sheets, before 2025, no finance balance) · Backlog (open at finance) · Recent, not in sheet · Sheet only (not in iGouna report) |
| `category`, `fee_type`                                                                                                                              | Works or Fees; fee type from the service and scope text: Admin, Design, Land utilization, Storage, Violation, Other                                                                        |
| `stream`                                                                                                                                            | After Delivery / Before Delivery from the sheet's EW column; blank for cases not in the sheets                                                                                             |
| `invoice_date`                                                                                                                                      | iGouna invoice date                                                                                                                                                                        |
| `invoice_paid_on`                                                                                                                                   | From the sheet                                                                                                                                                                             |
| `client_id`, `client`, `client_email`                                                                                                               | Client; email from the sheet                                                                                                                                                               |
| `unit_id`, `unit`, `sector`, `unit_type`                                                                                                            | From iGouna; `zone_sheet` is the sheet's zone spelling                                                                                                                                     |
| `service`                                                                                                                                           | iGouna description; `scope_of_work` is the sheet's scope                                                                                                                                   |
| `subtotal_currency`, `vat_currency`, `total_currency`, `rate`, `discount`                                                                           | Invoice currency figures                                                                                                                                                                   |
| `amount_before_vat_egp`                                                                                                                             | iGouna "Base SubTotal". **The figure to use for sales, targets and POC value**                                                                                                             |
| `total_incl_vat_egp`                                                                                                                                | iGouna "Sub Amount". Equals the sheet's "Value Of Invoice"                                                                                                                                 |
| `agreement_subtotal_egp`, `agreement_total_egp`                                                                                                     | iGouna agreement totals on the invoice                                                                                                                                                     |
| `dry_cost_egp`, `dry_cost_before_tax_egp`                                                                                                           | iGouna "Base Cost" and "Base Cost before Tax"                                                                                                                                              |
| `dry_cost_final_egp`, `dry_cost_source`                                                                                                             | Dry cost after the rule "none → total agreement value"                                                                                                                                     |
| `project_status`                                                                                                                                    | From the sheet, spelling normalised                                                                                                                                                        |
| `assigned_pm_raw`                                                                                                                                   | PM exactly as typed in the sheet                                                                                                                                                           |
| `poc_current`                                                                                                                                       | Current cumulative POC from the sheet, 0–1                                                                                                                                                 |
| `actual_start`, `contractual_duration_days`, `duration_days`, `revised_finish`, `contractual_revised_finish`, `actual_finish`, `ew_expected_finish` | Typed schedule inputs from the sheet                                                                                                                                                       |
| `handover_email_status`, `hold_reason`, `action_required`, `notes`                                                                                  | From the sheet                                                                                                                                                                             |
| `finance_remaining_incl_vat_egp`                                                                                                                    | GS only, from the 1 Nov 2026 finance file                                                                                                                                                  |
| `igouna_completion_ratio`, `igouna_completion_date`                                                                                                 | Stored for reference; used in no rule                                                                                                                                                      |
| `in_igouna_report`, `in_sheets`, `sheet_source`                                                                                                     | Where the row came from                                                                                                                                                                    |
| `placeholder_invoice_number`                                                                                                                        | True for RE sheet rows with invoice numbers of 1,000,000 and above                                                                                                                         |
| `value_incl_vat_sheet`, `dry_cost_sheet`                                                                                                            | The sheet's own figures, for reconciliation only                                                                                                                                           |

Counts: GS 10,346 (3,143 active, 7,114 historic, 7 backlog, 36 recent, 46 sheet
only). RE 1,814 (1,753 active, 3 recent, 58 sheet only). Fees 4,382, Works 7,778.

## agreements.csv — 15,785 rows, key `finance_system` + `agreement_id`

`case_ref` links to cases by invoice ID. `case_found` is false for 33
agreements whose invoice is not in `cases.csv`. `total` is in the agreement's
currency at `rate`.

## units.csv — 5,928 rows, key `unit`

Project, built-up area, grace period, contract date, delivery date, readiness
date, QC snag list start date, handover notice date, handover date, sales
status, PM status, client-relations status, status. `duplicate_unit_code` marks
unit codes that appear more than once in the source (9 repeated rows).

## project_managers.csv — 28 rows

`cases_current`, `cases_previous`, `open_cases_current` are counts from the
sheets. `name_variants` lists other spellings merged into the name. `active`,
`work_email` and `team` are blank for the owner to fill.

## assignments.csv — 3,522 rows

`assignment_type`: current, previous (handed over), shared. `inferred` is true
where the sheet held two names. "A / B" → A current, B previous (117 cases).
"A & B" → both shared (219 cases). `note` says what was inferred;
`pm_as_typed` keeps the original text.

## poc_history_2026.csv — 6,049 rows

One row each time a case's cumulative POC changed in the 2026 weekly grid
(first value included). `week_no` 1–45, `week_start` = Saturday, Week 1 = 3
January 2026. `poc_cumulative` 0–1. To rebuild any week, take the latest row
at or before it. Checked: the last value of every case equals `poc_current`
in `cases.csv` (2,393 of 2,393). One case has a decrease in its history.

## Not included yet

- POC history before 2026 (the 2024 and 2025 workbooks' weekly grids).
- Appreciations and escalations, and the baseline and updates log.
- Monthly sales, revenue, deferred and gross-profit tables.
- OD Real Estate finance analysis by quotation.

# 015 — All cases: one standard view, own columns, buttons

Spec: `docs/SPEC.md` → Screens, 2. Asked by the owner 2026-11-15.

## What changes

- One column set and order under every filter: Unit, Stream, Quotation,
  Invoice paid on, Invoice amount, Scope, Status, PM, Contractor, Progress,
  Max contractual.
- Each person can show, hide and reorder columns, and return to the standard
  view. Saved in a cookie in their browser (`cases_columns`), written by the
  `saveCaseColumns` action, so the server renders their view first time. No
  table: a preference, not data.
- Stream and status are buttons on top. Finance system, category and record
  class filters are gone.
- The list holds works cases only, historic left out (3,847 on the live data:
  3,844 active + 3 backlog). Fees and historic stay everywhere else.
- The PM filter lists PMs with at least one open case (12 of 29 live); the PM
  column is unchanged and names whoever holds the case.

## Read as (owner to confirm or change)

- "Remove the historic, active or backlog" = remove that filter and keep the
  historic invoices off this list, as its default did. They have no stream,
  PM or paid date, so they would be empty rows under the new columns.
- All cases is the admin's and viewers' page. A PM's page is My cases, which
  this change does not touch.

## Tests

`tests/unit/cases-schema.test.ts` (standard columns, saved view parsing, what
can be saved, the removed filters). Browser: the same columns under each
filter, buttons, PM filter, own view kept across filters and reset, viewer,
PM sent to My cases.

## Not now

- The same columns and chooser on My cases.
- Saving a view to the account (it is per browser).

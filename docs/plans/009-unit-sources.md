# 009 — Unit source imports

Roadmap item 8. Spec: `docs/SPEC.md` → thing 16.

## Source

The planning workbook's "RE Status" table is a Power Query merge (its M code
is stored inside the .xlsm): All Sales left-joined to the Client Relations
handovers (on "Unit Code (adjusted)") and to Ready Units (table
`Readiness6`). The tool copies that mapping.

## Built

- `0016_unit_imports.sql`: `unit_imports` (one per upload, with counts),
  `unit_import_rows` (the units as read), `unit_status()` (the workbook's
  Status rule), `unit_import_begin / _stage / _preview / _apply`;
  `unit_import_diff()` compares (not callable directly).
- `src/features/units/parse.ts`: reads each workbook in the browser,
  recognising which file it is from its tabs.
- Screen: Units → "Update from source files" (admin): upload, preview
  (counts, each difference, new units, units not in the list), apply,
  recent uploads.

## Rules (owner, 2026-11-12)

Typed-by-hand values are never replaced; blanks keep stored values; new units
only from All Sales; latest handover row wins; status recalculated unless
typed by hand; every change in the change history.

## Checked

`unit_imports.test.sql` 20 checks + the eight other files; 92 unit tests
(7 new for the reader); e2e; build. Browser, local copy of the real data:
All Sales (5,997 units, 79 added, 16 values), handovers (1,115 units, 76
values, 9 unknown), Ready Units (2,215 units, 52 values, 329 unsold not in
the list), each in about 2 seconds; the same file again → "Nothing to
change"; unit page shows the new values and history; a PM cannot open the
screen.

## Not now

Automatic refresh from SharePoint (graduation trigger: needs a Microsoft 365
app registration).

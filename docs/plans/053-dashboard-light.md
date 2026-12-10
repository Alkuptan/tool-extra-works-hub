# Plan 053 — a lighter Dashboard

**Why.** A test of ten people on the live site at once (2026-12-10) failed on
about nine screens in ten, and afterwards the Dashboard failed for the admin
alone: about 10 seconds, then "This screen could not be loaded". The free
database stops a read at 8 seconds.

**Cause.** `dashboard()` and `dashboard_cases()` (0024) read `select *` from
`dashboard_case_rows`. Each is used more than once inside the function, so the
database keeps a full copy: every column of `case_overview`, the whole schedule
included, for every case of the stream, once per function, on every visit.

**Change (0055, no screen change).**

- `dashboard()` reads the 16 columns its figures use.
- `dashboard_cases()` filters and orders on plain columns, then works the
  schedule out for the 25 rows of the page only.
- Same arguments and same result: the old and the new functions were compared
  on eight filter sets as admin and as viewer, identical each time.

**Measured (local copy, admin, After Delivery).** Figures 2.1 s → 0.5 s; case
table 1.4 s → 0.16 s.

**Rule from this.** A function over `case_overview` names its columns; `select *`
on it inside a function costs the whole schedule for every row.

**Not now.** Targets and Due actions (next heaviest); the hosting plan's own
limit (Cloudflare error 1102 under load) is not touched by this.

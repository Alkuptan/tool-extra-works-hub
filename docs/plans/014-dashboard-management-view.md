# 014 — Dashboard: what the management Power BI pages show

Spec: `docs/SPEC.md` → thing 14 ("Added 2026-11-15"). Source: the owner's two
screenshots of `EW Dashboard.pbix` (After Delivery, Before Delivery).

## Decisions taken with the owner (2026-11-15)

- No Destinations page, no baselines tile.
- Awarded = the quotation has its main (bulk) agreement, not only small ones.
- The look stays as it is; it may be restyled later.
- Further changes follow one at a time.

## Rules chosen here (owner to confirm or change)

- **Bulk agreement = agreements worth ≥ 10% of the invoice value before VAT.**
  On the live data the ratio has a gap there: 49 After Delivery works cases
  sit under 5%, 6 between 5% and 10%, then it rises steadily (median 75%).
- Awarded / Not awarded counts works cases without VOID and Cancelled. Live:
  After Delivery 2,109 / 95, Before Delivery 1,301 / 211 (Power BI: 2,801 /
  113 and 1,811 / 235 — it counts fees and any agreement).
- Completed against schedule: ±14 days around Max Contractual. Live After
  Delivery: 1,481 ahead, 196 on schedule, 279 behind, 12 without a date
  (Power BI: 1,506 / 231 / 225). Not shown for Before Delivery (only 98 of
  1,156 completed cases have an actual finish).
- "Newsletter" in Power BI = updates sent (2,746 live against 2,745).

## Built

- `0024_dashboard_management_view.sql`: view `dashboard_case_rows`
  (case_overview + the dashboard's names, awarded, finished);
  `dashboard()` with two more arguments (status, unit) and the new figures —
  the 7-argument one stays for the running site; `dashboard_cases()` for the
  table. No new table, no permission change: both read through RLS.
- Screen: two filters, seven more tiles, two cards, the case table. The
  overall success rate tile was removed the same day (owner).

## Tests

`supabase/tests/dashboard_management.test.sql` (15 checks: old = new without
the new filters, each tile, both filters, paging, PM and viewer limits);
`tests/unit/dashboard-schema.test.ts`.

## Not now

- The contractor chart's "Per duration" switch (rule not known yet).
- Gauges, the ring chart, colours and layout of the Power BI pages.
- Baselines, Destinations.

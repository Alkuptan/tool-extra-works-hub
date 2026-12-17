# 067 — A case added during the month counts on Targets

**Asked (owner, 2026-12-17):** "if a unit not in the target list when i
calculated at the start of the month but i added it after that and then added
a poc, it doesnt count in my achieved poc and target values, please review and
solve".

## What was found (live, read only)

Of 125 cases with a progress figure dated in December, 113 have a target, 11
are counted as "progress with no target", and one is counted nowhere:
GS-11438 (Hill-Villa-36), added on 10 December, 0% to 85%, about EGP 940,000.
It has no stream. Its unit is marked "Handover" with no delivery and no
handover date, so the rule of plan 033 left the stream empty, and
`month_extra_progress` lists only cases with a stream. "Reset and recalculate"
could not give it a target either (targets are per stream). Nine works cases
stood like that, six added in December; 996 units are handed over with no
dates, so it would keep happening.

## What changes (migration 0076)

1. `stream_by_dates`: a unit with no delivery and no handover date whose status
   says handed over gives After Delivery (DECISIONS 0081). The nine cases are
   filled by the migration.
2. `month_extra_progress` and `month_extra_progress_saved` no longer leave out
   a case with no stream. The Targets page lists it with "Stream not set",
   counts it in the list's totals and says so in a line above the list.

## Not changed

- A case added mid-month still gets a target only when the admin presses
  "Reset and recalculate" (DECISIONS 0054); until then its progress counts as
  achieved against a target of nothing.
- The totals on the cases list already counted such a case.

## Checks

`targets_rules.test.sql` (a no-stream case is listed, both twins agree),
`unit_dates_sheet.test.sql` (four checks on the new rule), the Targets screen
as a PM and as the admin on the test copy.

# 063 — A zone for a case that arrives with no sector

Owner, 2026-12-13: eight open cases had no zone. They came in through
iGouna's Invoice Summary, which has no Sector column (only Invoice Detail has).

- Six were set on live by hand on the owner's word (NB-058 ×3 North Bay,
  K5-1C-0-2 Kamaran, ASV-144A and HC-14 Ancient Sands), each in the Activity
  log. TU3-01A and Y-8 wait for the owner's answer.
- Standing rule (0073, in `case_fill_from_invoice`): no zone, no sector, no
  other case of the unit with a zone → the zone carried by the cases of units
  whose code starts with the same letters, when at least 10 carry a zone and
  95% agree (case and spacing aside). Split neighbours give nothing.
- Tests: four checks added to `supabase/tests/paid_date_zone.test.sql`.
- Not now: a zone from the unit's project on Units (the names differ from the
  zones); filling the cases already in.

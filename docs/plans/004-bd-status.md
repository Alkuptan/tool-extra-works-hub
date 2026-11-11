# 004 — Before Delivery status

Roadmap item 3. Spec: `docs/SPEC.md` → Case → Before Delivery status.

## Decisions taken with the owner (2026-11-11)

- Straight line for every product; weight curves ("Percentage Template") are a
  later feature — the template was not on this PC.
- Groups: built form and modifications (15 months) — Unit Extension,
  Interiors, Roof Room, Arch. Modifications and anything unrecognised; pools,
  landscape and outdoor (6 months) — pools (heater, jacuzzi), landscape,
  softscape, pergola, outdoor / garden room, Jetty, SOG, Shutters. Mixed
  scopes take the longer window. Admin can set the group per case.
- Window start: actual start, else first progress week, else the default.
  Expected finish for "at risk" = later of revised finish and window end.
  Ahead = more than 15 points above target.

## Built

`0011_bd_status.sql`: `cases.bd_product_group`, `bd_group_for_scope()`,
`bd_status()`, `case_overview` re-created with `bd_group`, `bd_window_start`,
`bd_window_end`, `bd_target_today`, `bd_status`, and `schedule_status` (the
contractual index for AD, the BD status for BD) which All cases shows, sorts
and filters. Case page block; admin field "Before Delivery group".

## Checked

`bd_status.test.sql` 21/21; earlier SQL files 105/105; `pnpm verify`; the
list, the case block and the group change in the browser.

## Data notes

- Only 13 of 354 open BD cases have a unit readiness date, so "At risk for
  handover" shows for none yet.
- 127 open BD cases start their window at their first progress week; the
  progress history only goes back to January 2026.
- The old BD sheet's status (Grace / On Track) measured the unit's handover
  state, not progress, so it cannot be compared.

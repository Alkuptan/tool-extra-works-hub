# 032 — Sequence of works between two cases, targets by planned finish, After / Before filter

Asked by the owner 2026-12-05. Their choices: Before Delivery targets keep an
even slice for every case and fill the requirement on the late and nearest
first; the following case's dates follow by themselves.

- **Sequence of works.** `case_links` (0038): one row per following case
  (`case_id`, `predecessor_id`, `relation` FS / SS / FF / SF, `lag_days`).
  `case_overview` works the dates out on read through `case_link_dates`: the
  other case's actual start or finish, else its planned start and Max Planned
  (never the contract finish). A linked date replaces the normal rule
  outright, so no mobilization is added; a date set by hand still wins; the
  other end is the case's own duration away (`case_duration_days`).
- **Who.** Only an admin: `set_case_link` (same unit, no circle, a note) and
  an admin-only delete policy with a trigger that writes the history. PMs and
  viewers read it for the cases they see. `canSetSequence`.
- **Case page.** A "Sequence of works" line at the top of Schedule: what the
  case follows, what follows it, and for the admin a dialog (case, kind, gap,
  note; remove). Planned start / finish say "follows …".
- **Targets.** `generate_targets`: a Before Delivery case is measured to Max
  Planned (delivery date only when it has none), for the even slice and for
  the order of raising. Hold cases were already left out. The Targets page
  has a Delivery filter (After / Before) and marks a passed deadline "late".

Checked on live before building: 529 open works cases, 32 on hold (none with
a target), 131 units with two or more open cases.

Migration 0038. Permission change in all three places (policy, helper, spec
role table) with tests.

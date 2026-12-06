# 031 — Template durations and handing over, two photos side by side, off hold from the list

Asked by the owner 2026-12-04.

- **The contractual duration excludes the 30 days of mobilization.** Checked
  against the schedules built on live: in most, mobilization starts 30 days
  before the case's planned start and ends the day before it, and the last bar
  finishes on the contractual date. `buildFromTemplate` now puts mobilization
  before the start date and lays the activities over the whole duration.
- **Handing Over at the end**, inside the duration: 7 days, or 14 when the
  duration is 150 days or more (built schedules: 7 days in 11, 9 to 14 in the
  longer ones). Three figures per template (`handover_days_short`,
  `handover_days_long`, `handover_long_from`), editable on the Templates tab;
  0 leaves it out. "Handing Over" is removed from the two activity lists that
  had it as a share (Jetty, Simple works).
- **Two photos on the photo layout**: `newsletter_units.photo_split`
  (`stacked` as before, or `side_by_side`); `photoGridShape(count, split)`;
  carried in the view and its snapshot, so page, exports and email follow.
  The choice shows in Photos only when the layout has no timeline and two
  photos are in use.
- **Off hold from the Units list**: the list only showed the On hold mark;
  taking it off was in the unit's own Hold section. `HoldRelease` beside the
  mark calls the same `setUnitHold`, after a confirmation that shows the
  reason.

Migration 0037. No permission change: the new settings follow the rules of
the tables they are on.

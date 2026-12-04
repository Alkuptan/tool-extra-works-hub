# 028 — Newsletter: hold shown on the page, photos removed together, Tab for the name

Asked by the owner 2026-12-04.

- **Hold on the page.** `ScheduleVerdict` gains "ON HOLD"; `buildNewsletterView`
  takes `unit.onHold` (from `newsletter_units.hold_reason`) and prints it in the
  Status pill, in the preview, the JPG / PDF and the PowerPoint alike. A held
  unit can still be ticked Sent. The reason stays internal.
- **Photos.** `deleteUnitPhotos` (several of one unit at once, same permission
  as the single delete) and marks in the photo picker.
- **Client name.** Tab on the empty Client box fills the greyed-out name.

No database change. Checked: unit tests for the verdict and the schema; the
three flows in a browser on the local copy.

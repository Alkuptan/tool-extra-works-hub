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

## Added the same day

- **Preview fits its zone**, with zoom (`NewsletterExport fit`).
- **The PM is copied** on an email someone else prepares (`ccFor(…, senderEmail)`),
  on the case page and the newsletter page.
- **Cases on hold are visible** on the newsletter page and the Units list.
- **Add a hold in the time schedule** (`insertPause` in `schedule-shift.ts`).
- **Concern points** start with a capital letter (`capitaliseConcern`).
- **Site photos folder** folds away and scrolls in its own short window.

Still no database change. Checked in a browser: no sideways scroll at 1366 and
1920 wide, zoom in and back to Fit, the PM's address in the Cc line, the
on-hold marks, and a 5-day hold moving the next activity by 5 days. The folder
section needs a real folder picked by a person, so it was only type-checked.

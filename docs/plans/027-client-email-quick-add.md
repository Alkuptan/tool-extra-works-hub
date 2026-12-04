# 027 — Add the client email from the case or the newsletter page

Asked by the owner 2026-12-04. The client record already lives on the unit
(plan 019, `set_unit_client`) but could only be typed on the Units screens.

- `features/units/components/unit-client-dialog.tsx`: a button and dialog
  calling the existing `setUnitClient` action; `getUnitClientByCode`.
- Placed in the case page header and on the newsletter unit page, admin only.
- No database change, no new permission (setting a unit's client was already
  the admin's).

Checked: a screen test adds an email from a case page and sees it on the case.

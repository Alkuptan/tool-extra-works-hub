# 072 — The progress box saves by Enter and by clicking out

**Asked (owner, 2026-12-20):** "i want the poc to be able to press the save
button next to poc in all cases by enter or by clicking out not just the
mouse click".

`PocInput` (the cases list and the case page):

- Enter in the figure, or in the reason, does what Save does.
- Leaving the box (a click or Tab outside it) saves a changed figure. It stays
  quiet, and the figure stays in the box, when it cannot be saved as it is:
  no number, outside 0–100, a lower figure with no reason yet, or one the
  database already refused as below the month's start (the offer to send it
  for approval is showing).
- Moving between the figure, its reason and its Save button is not leaving.

No database change; `record_poc` rules as before.

Checks: a screen test in `tests/e2e/register.spec.ts`; on the test copy as PM
and admin, list and case page.

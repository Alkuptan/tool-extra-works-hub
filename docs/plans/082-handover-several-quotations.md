# 082 — Hand over several quotations of a unit in one email

**Asked (owner, 2026-12-21):** "what if i want to handover more than one
quotation for the same unit make a way".

## Found

The way existed (SPEC 15): on a case whose handover is due, the unit's other
cases whose handover is due could be ticked into the same email. It showed
only as one plain line, and only when another quotation was already at 100%,
so with the other quotation still running nothing said it was possible.

## What is built (screen only; no database or rule change)

- The choice is a named box, "Hand over several quotations of this unit in
  one email", with what ticking does and Tick all / Untick all.
- Under it, the unit's other running works quotations not at 100% are named
  with their progress and a link (`notYet`, from the case page's `unitCases`):
  bring one to 100% and it shows to tick.

## Checks

On the test copy in a browser: with the unit's other quotation at 31% the
line named it; brought to 100% it showed to tick; ticked, the draft's subject
and text carried both quotations and Mark as sent recorded both.

# 069 — The Targets sheet has a sub-total per stream

**Asked (owner, 2026-12-20):** the downloaded sheet showed one difference
(EGP -10,785,653) where the screen shows two, one per stream card
(-9,345,971 and -1,439,682): "yes add a sub-total per stream to the sheet,
please see if all cases that have poc are in this sheet".

## What changes

`targetSheets` (`src/features/targets/export.ts`): each list sheet ends with a
line per stream ("After Delivery total", "Before Delivery total", then any
other) above the Total, and the By PM summary carries the same lines. A sheet
whose cases are all of one stream keeps its single Total. No database change.

## What was checked (live, read only)

Of 179 cases with a progress figure dated in December, 162 have a target and
17 are listed as progress with no target; none is left out. All 54 such cases
of the PM in the owner's sheet are in it.

## Checks

`tests/unit/targets-export.test.ts` (a new test), `pnpm verify`, the file
downloaded on the test copy.

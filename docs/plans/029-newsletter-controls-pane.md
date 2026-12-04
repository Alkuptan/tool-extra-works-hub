# 029 — The newsletter controls pane, tidied

Asked by the owner 2026-12-04, with a screenshot: the photo tile's controls
overlapped and the left pane scrolled sideways. "Review the design; do not
remove what I do, adjust how I do it."

- **Photo tile**: the bin sits on the photo's corner; one row under it with
  Use and the two arrows. "Remove several" is a mode of its own (click the
  photos, or mark a group), so the tile no longer carries a second checkbox.
- **Pane**: `PaneSection` (a `<details>`) around each group, with a status
  hint; `PaneJump` quick links; 23rem wide, `overflow-x-hidden`. Layout starts
  folded once a layout is chosen; everything else starts open.
- Every control that was there is still there, in the same order.

No database change. Checked in a browser at 1366 wide: the pane's scroll width
equals its width, no element reaches past its edge, sections fold, the jumps
scroll to their section, and "Remove several" marks and removes.

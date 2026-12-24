# 089: the cases list stays where the person is

**Asked (2026-12-24):** "when I scroll and there is a refresh it gets to the
top, not where I was already."

**Found.** After the list had grown on scroll, the first time the page was
drawn again (8 s after a progress figure saved in a row, or by Refresh) it
came back with all its rows, and `CasesGrowth` was given a new `key` because
the number of rows had changed. A new key draws the whole list again from
nothing: the frame was a new one, at its top.

**Change.** The key is the filters and the sort only. A list read again longer
is the same list: `CasesGrowth` drops its added rows in place (they are in the
page's own rows then) and the frame, and the place in it, stay. Other filters
or another sort are another list and still start at the top.

**Checked.** Built tool, test copy, admin and PM: scrolled 1,500 to 5,400
pixels down a list of 125 to 175 rows, saved a figure in a row, waited for the
refresh: the list was at 0 before the change and stays in place after it; the
header's Refresh the same; a phone width the same.

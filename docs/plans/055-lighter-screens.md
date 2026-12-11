# Plan 055 — lighter screens (the hosting plan's processing limit)

**Why.** After plan 054 the database answers in time: in the ten-people test of
2026-12-11 (13:26 UTC) a screen took 1.5 s. The site still refused 118 of 302
screens, 113 of them with Cloudflare's "Error 1102", and for a quarter of an
hour afterwards even the sign-in page was refused now and then.

**Cause.** The free Cloudflare plan allows 10 ms of processing per request,
with an unstated tolerance for going over "infrequently". Measured on the test
copy (built tool, processing time of the server per open): sign-in 14 ms, Help
42 ms, the case page 76 to 106 ms, the cases list 106 to 124 ms, Due actions
155 to 222 ms, Targets 360 to 479 ms. The time follows the size of the page
drawn: Targets drew every line of the month (646) and sent 3.2 to 4.9 MB.

No screen can be brought under 10 ms with this stack; the heaviest can be cut
by a large factor. One screen per pull request, measured before and after.

## Step 1 — Targets (done)

- The page works every line out as plain values (`src/features/targets/rows.ts`,
  `targetRow`) and hands them to `TargetsTable`, which draws the first 50 and
  adds 50 as the list is scrolled ("Showing 50 of 646", Show more, Show all).
- The cards, the totals row, the filters and the download are worked out over
  every line, as before. A click on a heading sorts every line, drawn or not
  (the table sorts its own lines; `SortBody` reads only what is drawn).
- The download reads the same lines (a line carries the download's fields), so
  they travel once.
- No database change, no change to what a target is.

**Measured (test copy).** PM with 601 lines: 360 → 89 ms, 3,155 → 564 KB.
Admin, 646 lines: 479 → 112 ms, 4,891 → 731 KB. With Show all pressed the
screen's text is the same as before for the admin, a PM and a viewer.

**To know.** The browser's own "find on page" finds only the lines drawn:
press Show all first.

## Next (each needs the owner's go-ahead)

2. Due actions: the same for its long groups.
3. The admin's case page (930 KB against a PM's 87 KB).
4. The ten-people test again, at a quiet hour.

# 066 — Filter the cases list by project

Owner, 2026-12-15: "i want the casess window to be able to filter by project
also the exoport to be based on the filter currently when clicking the export".

"Project" is the case's zone (Ancient Sands, Tuban Townhouses, …).

## What changes

- A **Project** list beside Contractor and PM on the cases list: the zones of
  the cases the person may read (a PM: their own), one name each whatever the
  capitals (live: 71 spellings of 58 zones), and **No project** (no zone).
- The address carries `zone=`; `listCases` matches the zone without minding
  capitals. The bulk sheet opened from a filtered list keeps it.
- The list of zones comes with the list's one frame read (`cases_list_frame`,
  migration 0075): no extra request.
- **Export** already sent the list's filters; the new one goes with them. The
  sheet holds the cases the filters give when Export is pressed (checked in a
  browser with the project filter on).

## Not now

- No change to who reads what: the function runs under the caller's read rules.
- Zone spellings are not rewritten in the data.

## Tests

- Database: `cases_list_frame.test.sql` (one name per zone; a PM's own zones).
- Unit: the filters accept a zone, refuse a pattern character.
- Screen: choosing a project narrows the list and the count.

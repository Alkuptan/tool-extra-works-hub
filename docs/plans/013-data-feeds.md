# 013 — Data feeds for other teams

Owner's request (2026-11-12): teams that linked the planning sheet into Excel
or Power BI need the tool's data. Spec: `docs/SPEC.md` → thing 19.

## Decided with the owner

- Both a live link (Excel / Power BI "From Web") and a daily file in a shared
  folder.
- Tables: cases, PM targets, contractor targets, units, monthly figures.
- No client names or emails; never margin or dry cost. Finance figures only
  in links made with "include finance figures".

## Built

- `0020_data_feeds.sql`: `data_feed_keys` (fingerprint only, admin RLS),
  `create_feed_key` / `revoke_feed_key` (admin), `feed_csv(key, table)` —
  the CSV built in one statement, callable without a sign-in, checks the key,
  counts each use. `csv_cell()` turns blanks into empty cells (concat_ws drops
  NULLs and shifted columns — caught by a field-count check).
- `src/app/api/feeds/[table]/route.ts`: `/api/feeds/<table>.csv?key=…`,
  public in the middleware; UTF-8 CSV with BOM.
- Data feeds screen (admin): create a link per team, links shown once with
  Copy, list with last use and count, revoke; Excel and Power BI steps.
- `scripts/export-feeds.ts` (`pnpm export-feeds`, `.env.feeds`): one workbook,
  a sheet per table, columns typed (dates, numbers, codes as text), written
  to a temporary name then swapped in.

## Checked

`data_feeds.test.sql` (12); every table's rows line up with its header
(5,050 cases, 5,921 units, 286 PM and 283 contractor targets); the screen
driven by a browser (create, use, revoke → 404); the daily export written.

## Not now

Writing to SharePoint without a synced PC (needs a Microsoft 365 app
registration, a dev-team item).

- Feeds are returned by the database as plain CSV (0022, a "text/csv" domain) and streamed through, so the web server does not unpack about 1.6 MB per refresh (it used 0.2-0.5 s of processing). Cases come in parts of 1,000 (0021): one piece took about 3 s on the cloud, the limit for calls without a sign-in.

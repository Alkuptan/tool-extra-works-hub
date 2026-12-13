# PROJECT.md — project-specific knowledge

> The counterpart to `docs/template/RULES.md` (which is overwritten on
> template updates). Everything THIS project learned the hard way goes here.
> Claude: when you hit a gotcha that cost more than 30 minutes and isn't
> project-specific, ALSO open an issue on the template repo quoting it.

## Gotchas

### `jsonb_populate_record` refuses `""` for numbers and dates

The import functions receive every cell as text. A blank cell is `""`, and
`jsonb_populate_record(null::cases, row)` raises "invalid input syntax for type
numeric" on it — which the per-row exception handler turned into 10,299
rejected rows on the first real run. `jsonb_drop_blanks()` now strips blanks
before anything else, which is also what makes "a blank never wipes a stored
value" true. Any new import function must do the same.

### Two POC entries in one transaction need `clock_timestamp()`

`poc_updates.entered_at` orders the history. With `default now()` two entries
made in one transaction share a timestamp and "latest" becomes arbitrary. The
column defaults to `clock_timestamp()`.

### An RLS-refused UPDATE is silent

With no update policy, `update cases ...` from a PM does not raise: it touches
zero rows. Tests must assert that nothing changed, not that an error was
thrown (`pg_temp.refused` in `supabase/tests/register_rules.test.sql` does
both).

### iGouna's Invoice Detail report does not name its finance system

The Agreement and Invoice Summary reports carry the company block ("El Gouna
Services" / "Orascom Development Egypt"); Invoice Detail does not. The admin
chooses, and `import_preview` compares invoice + quotation pairs with both
systems and refuses a file that matches the other one. Invoice numbers alone
cannot tell: they overlap.

### The Agreement Report's Total includes tax

It equals iGouna's "Agr Total", usually 1.05× or 1.14× the "Agr SubTotal".
Margin must use the subtotal (`cases.agreement_subtotal_egp`).

### `next build` needs Google Fonts

`src/app/layout.tsx` uses `next/font/google`. On a machine that cannot reach
fonts.googleapis.com the build fails with a font error that has nothing to do
with the code.

### Local Supabase uses ports 5542x, not the default 5432x

The newsletter tool's local stack runs on the same PC on the defaults.
`supabase/config.toml` moves this project to 55421 (API), 55422 (database),
55423 (Studio) and 55424 (mail), so both can run at once. `.env.local` points
at 55421.

### `supabase config push` applies even when told no

In a non-interactive session the CLI does not wait for its Y/n prompt: piping
`n` still applied the change. It also pushes every section, filling gaps with
defaults. Cloud auth settings were set from a separate config folder holding
only the live values (site URL, redirect list, sign-up off). Treat any run as
a real push.

### `pnpm db:types` on Windows writes `database.types.ts'`

The `sh -c '...'` quoting in the script leaves a quote in the file name, so
the real types file is not updated. Generate with
`supabase gen types typescript --linked > src/lib/supabase/database.types.ts`
directly, or use `db:types:local`.

### Generated types make every function argument required

`supabase gen types` types each RPC argument as a required `string`, even when
the function takes NULL to mean "not given". `src/features/requests/actions.ts`
passes those through `orNull()`; do the same rather than sending "".

### The API returns at most 1,000 rows per request

`supabase/config.toml` (and the cloud project) cap PostgREST at `max_rows =
1000`. Asking for more silently returns the first 1,000 — the Finance screen
first showed 504 of 602 invoices. Read in pages with `.range()` when a list
can pass 1,000 (see `listFinanceComparison`).

### SheetJS counts columns from the first used one

`sheet_to_json(ws, { header: 1 })` starts each row at the sheet's first used
column, so on a tab that starts at column B, index 0 is B. The Planning
Dashboard loader read every block one column off until it forced `range` to
start at A (`rows()` in `scripts/load-dashboard-history.ts`).

### Local file uploads fail with 42P10 after `supabase link`

Linking pins the cloud's storage version in `supabase/.temp/storage-version`;
the next migration run moves the local storage schema to that version while
the running storage container stays old, and uploads return 500 ("no unique
constraint matching ON CONFLICT"). `pnpm exec supabase stop` then `start`
(this project's folder only) brings the container up to date; data is kept.

### The unit source workbooks differ tab by tab

The planning workbook's Power Query (stored inside the .xlsm, readable by
unzipping `customXml`) appended the handover year tabs by column position;
the headings differ ("HON Date" in 2024–25, "HON" in 2026), so
`src/features/units/parse.ts` finds columns by heading per tab. "2025 HOs"
has a tab whose used range runs to row 1,048,552 — read only the tabs needed.
Ready Units' table `Readiness6` starts at row 12 under summary rows.

### A view over case_overview is slow until the table statistics exist

Right after `pnpm load-data:local` the first read of `newsletter_quotations`
took 2.5 minutes; after `analyze` it took 0.1 s. The cloud analyses on its
own; locally, run `analyze` after a bulk load before timing anything.

### Code copied from the newsletter tool arrived with Windows line endings

Its clone checked out CRLF, which broke exact-text edits. Normalise with
`sed -i "s/
$//"` before editing copied files.

### The Worker bundle has a 3 MiB free limit

Browser-only libraries are kept out of the server package (DECISIONS 0029):
2,399 of 3,072 KiB gzipped after that. A Windows build measures much smaller
than the real one: measure with a Linux build (Docker `node:22`, `pnpm
build:cf`, `wrangler deploy --dry-run`) or read the CI deploy log. A new
library used only in the browser goes on the list in `next.config.ts`.

### Supabase's emailed invite lands on the login page

Its link signs the person in with the token after a "#" in the address,
which the server never receives; they land on /login with no password set.
And on the free plan "Forgot password" emails reach only the owner. Use the
Users screen's copy-a-link invite / "New sign-in link" (DECISIONS 0034).

### A rule asked once per row must be cheap for a PM with hundreds of cases

`pm_holds_unit` matched every case the PM holds on each call; RLS calls it per
row of `newsletter_units`, `unit_photos` and `edition_units`. With two PMs
holding 300–600 cases the newsletter pages passed the 8-second limit on the
cloud and failed (0040 asks from the unit's side, through an index). Time any
per-row rule as a PM holding ~600 cases, not as the seeded PM with two.

### A unit looked up by a function inside a view needs `OFFSET 0`

`newsletter_quotations` found each case's unit with a lateral
`select unit_id_for_code(c.unit_code)` joined to `units`. The planner folded it
into the join and, for someone who sees many cases, tested every case against
every unit (200,000 function calls): "57014 statement timeout" on the newsletter
pages for the admin and big PMs, while a PM with few cases got through. 0043
adds `OFFSET 0` so the lookup runs once per case. `select *` hid it (a different
plan): time a view with the columns the screen really asks for.

### An UPDATE or DELETE with no WHERE is refused through the API

The API's database sessions load Supabase's "safeupdate" guard, and it applies
inside `security definer` functions too: `update case_figures_state set …;`
(a one-row table) failed with "UPDATE requires a WHERE clause" when an admin
pressed the button, although the same function passed every psql test (psql
sessions do not load the guard, and the test cannot load it). Always write a
WHERE, and cover a new function called from the screen with a screen test.

### A function that reads `case_overview` for some ids must fix the shape of the read

`... from case_overview o join other t on … where o.id = any (ids)` let the
planner work the whole register out once per row of the other table; on the
local database the process was killed for memory. Work the view out first and
alone (`with live as materialized (select … where id = any (ids))`, or a
sub-select with `offset 0`), never `p is null or id = any (p)` in one
statement, and set `plan_cache_mode = force_generic_plan` so the first call
and the hundredth behave the same (0056).

### A Suspense boundary on screen can swallow the redraw after a save

On a production build (`next build` + `next start`; not `pnpm dev`), a server
action that revalidates sends the screen drawn again in its answer. When a
Suspense boundary that is already showing its content has to wait for a part
of that answer (a `loading.tsx` around the page, a late promise inside it),
the new drawing was often never shown: the screen kept the old figures until
reopened, with no error anywhere. Found on the case page's Progress card
(2 of 8 saves followed). See DECISIONS 0071 for what replaces the boundaries.
Worth an issue on the template repo: its `loading.tsx` advice leads here.

### Working from a cloud session (Claude Code on the web)

- The session's own environment holds the CLOUD keys, and they win over
  `.env.local`: a plain `pnpm dev`, `pnpm build` or `next start` points at the
  live project. Start them with the local values exported
  (`set -a; . ./.env.local; set +a`). `pnpm e2e` forces the local values by
  itself and refuses any other database (DECISIONS 0073).
- Docker is there but not running: start `dockerd`, then
  `pnpm exec supabase start -x edge-runtime,functions,analytics,vector,realtime,imgproxy,studio`
  (the edge runtime cannot start there).
- `pnpm db:types:local` fails there; generate with
  `supabase gen types typescript --db-url postgresql://postgres:postgres@127.0.0.1:55422/postgres`
  and run prettier on the file.
- The database password cannot be used from there (HTTPS only): migrations
  reach the cloud through the deploy (DECISIONS 0035).
- `pnpm e2e` there: `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium-<n>/chrome-linux64/chrome`
  (the session's browser is not the build the project's Playwright expects).

## Graduation triggers

<!-- Requests the scope guard blocked (RULES.md). Each becomes an agenda item
when the dev team gets involved. -->

- **Financial data and client contact details** are held (DECISIONS 0003).
  Confirmed with the owner; needs company accounts and backups at handover.
- **A direct iGouna feed** instead of file upload.
- **Automatic refresh from SharePoint** of the Client Relations handover file
  and the other unit sources (needs an app registration; blocked on the tenant).
- **Sending the welcome, handover and newsletter emails from the tool.** The
  tool will compose them (roadmap 7 and 9); a person sends.
- **Contractor and QC logins** for the inspection workflow.
- **Opening the site photos from OneDrive with the PM's own Microsoft
  sign-in** (asked 2026-11-16): needs the same app registration. Until then
  the newsletter reads the folder OneDrive keeps on the PM's computer.
- **Sending client emails automatically from the PM's own mailbox**
  (Microsoft 365 app registration with tenant admin consent). Until then the
  tool prepares an Outlook draft and the PM sends it (roadmap item 7).

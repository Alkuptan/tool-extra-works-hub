# Plan 047 — many people on the tool at once

Reported by the owner, 2026-12-09: with several PMs on the tool at the same
time it "gave errors and reload and didn't work at any of them"; asked to
review and optimise for more than 9 people at once.

## What was found

1. **Every link asked for its page in advance.** Next fetches each link that
   scrolls into view. Measured on a production build: one person opening the
   cases list sent 68 requests to the server (an admin 98), Due actions 54
   (86). Ten people working is thousands of requests a minute against the
   free hosting plan's limits (1,000 a minute, 100,000 a day): past them
   Cloudflare answers everybody with an error until the limit resets.
2. **A busy database looked like being signed out.** When the profile could
   not be read, the tool treated the person as anonymous and sent them to the
   login page.
3. **A failed read showed the bare crash page**, and reloading it over and
   over is what keeps a busy tool busy.
4. **The database itself has a ceiling.** Read-only test on the live
   database (service key, 8 reads a screen): 5 screens loading in the same
   second took about 6 s; 9 took close to a minute with errors. Reproduced on
   the local copy with the database slowed down: the errors are reads passing
   their time limit (57014) and no free connection (PGRST003).

## Changes

- `src/components/link.tsx`: the tool's link, Next's with `prefetch` off.
  Every screen imports it instead of `next/link`. A screen is asked for when
  it is clicked; `loading.tsx` shows its skeleton at once. Measured after: 1
  request a screen.
- `currentUser` (`src/lib/supabase/dal.ts`): a profile that cannot be READ
  throws; only "no such profile" means signed out.
- `src/components/busy-screen.tsx`, used by `src/app/error.tsx` and
  `src/app/(app)/error.tsx`: "This screen could not be loaded. The tool is
  busy", one automatic second try after 4–10 seconds (spread out, so people
  refused together do not come back together), then a Try again button.

## Tried and left out

- Queueing a screen's reads (at most 4 at a time) with one retry: no
  measurable difference in the local test, so it is not in.
- Reading a PM's totals from the cases and their latest progress instead of
  `case_overview`: not lighter on the live database.

## What is still true

The free database works out each case's schedule on every read. About five
heavy screens loading in the same second is what it carries; more than that
slows everyone down, and now shows the busy screen instead of failing.
Raising that ceiling is one of:

1. "Show more" on the cases list brings only the new rows (today each step
   reads the whole list again).
2. Keeping the schedule figures in a table (plans 043 and 046, "not now").
3. A paid database size: a handover item (RULES: free-tier facts).

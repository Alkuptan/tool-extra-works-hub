# 086 — Lighter screens on the free plan, round of 22 December

Owner, 2026-12-22: Cloudflare's "Error 1102" during the day with about six
people working; stay on the free plan and lighten the screens. One pull
request per step, each measured before and after.

## Measured first

Built tool on the test copy (2,000 added cases, 500 of them running, a PM
holding 600), the server's processing per request, 40 opens each:

| Screen            | first load of the address | a move inside the tool |
| ----------------- | ------------------------- | ---------------------- |
| "/" (then /cases) | 21 ms, then the list      | —                      |
| Cases list, PM    | 75 ms                     | 37 ms                  |
| Cases list, admin | 58 ms                     | 33 ms                  |
| Due actions, PM   | 43 ms                     | 23 ms                  |
| Case page, admin  | 34 ms                     | 21 ms                  |
| Targets, admin    | 129 ms                    | 87 ms                  |
| Help              | 28 ms                     | 16 ms                  |

The first load of an address (typed, reloaded, opened from the phone's home
screen, or after an error page) costs up to twice a move inside the tool,
and it is what people do when a screen is refused.

## Step 1: the first load

- "/" is answered by the middleware with the way on to /cases: 21 → 4 ms,
  and no screen drawn for it. The home-screen app and the tool's name in the
  header open /cases directly.
- On a first load the page is drawn by the browser from the data the answer
  already carries, not also as HTML on the server (`PageFrame`: the skeleton
  is what the server draws). Moves inside the tool are unchanged.

**Measured after** (same way): cases list 75 → 58 ms (PM), 58 → 48 (admin);
Due actions 43 → 24; case page 34 → 29; Targets 129 → 87; Help 28 → 18.

**To know.** A person sees the skeleton for a moment on a first load, then
the screen. A page that sends the person elsewhere, or "not found", now
answers 200 and the browser does the rest (checked: a PM typing /dashboard
lands on the cases list; an unknown case shows the 404 screen).

## Step 2: Targets for the admin

**Corrected first.** The 87 ms measured for the admin's Targets came from the
test copy, where 1,500 cases had been completed inside the month and each
became a line. With the test copy shaped like the live month (502 targets
issued, as live December has 520), a move to Targets costs the admin 42 ms
and a PM 27 ms; Help, which reads nothing, costs 20 and 15.

**Measured properly.** Two built copies side by side (before / after), six
rounds of 50 opens each in turn, so the machine's own ups and downs fall on
both alike.

**Tried and not kept.** Handing the lines to the browser as one text halved
the answer (305 → 172 KB) and changed the processing by nothing (42.2 →
41.1 ms, the check screen moved by as much): not kept.

**Kept.** The list reads only the 18 values of a line it shows instead of all
26 (`TARGET_COLUMNS` in `queries.ts`): 43.8 → 39.0 ms for the admin, 28.8 →
27.9 for a PM. Small.

## Where this round stands

A screen that reads nothing costs 15 to 20 ms here, above the free plan's
10 ms, and the busy screens 25 to 45. What is left to take off a single
screen is a few milliseconds each. The numbers here are from a test machine;
the true figures are on Cloudflare's own page (Workers → the tool → Metrics:
CPU time and errors), which only the owner's account can open.

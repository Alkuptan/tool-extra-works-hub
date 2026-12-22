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

## Next steps (not built yet)

2. Targets for the admin: 551 KB of lines for one answer (87 ms).
3. The cases list's own cost inside the tool (33–37 ms for 25 rows).

# 084 — The bell's number on the app's icon

**Asked (owner, 2026-12-21):** "can i make the app on pc and iphone to have a
like notification dot on the icon ... based on the notification icon inside
the window that we created recently that view the new cases".

## What is built (browser only)

`NewCasesBell` calls `navigator.setAppBadge(n)` with its own number and
`clearAppBadge()` at zero, where the browser has them (an installed app in
Chrome / Edge on a computer and on Android where the launcher shows it;
iPhone home-screen apps from iOS 16.4, after notifications are allowed: asked
once on a press of the bell, in the installed app only).

## Not built, on purpose

A number that moves while the tool is closed needs a background worker and
push messages: a notification pipeline, which the template keeps for the dev
team (RULES, scope guard). Recorded as a graduation item if wanted.

## Checks

In a browser on the test copy with the two calls replaced by a recorder: the
bell showed 2 and the icon was set to 2; closing the bell cleared it. A real
installed icon cannot be seen from the test machine: to confirm on the
owner's computer and phone after the deploy.

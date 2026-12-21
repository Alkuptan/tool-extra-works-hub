# 076 — The handover page as large as the newsletter in the email

**Asked (owner, 2026-12-21, with a screenshot of a sent handover email):**
"the hand over email photo size is so low, want to make it like the newsletter".

## What is built

The handover page was put in the email 600 pixels wide, whatever the
newsletter used. It now takes the newsletter's own setting (Newsletters →
email settings, "picture width"; 1000 on the live site), read on the case
page only while a handover email is due. The picture is drawn at twice that
width, as the newsletter's is, so it stays sharp. No database change.

## Checks

On the test copy: a handover draft downloaded with the page ticked carries
the picture at width 1000 (a 2000-pixel picture); `pnpm verify`.

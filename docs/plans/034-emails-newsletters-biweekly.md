# 034 — Newsletters on the Emails screen, bi-weekly from the last one sent, search and sort

Asked by the owner 2026-12-06: the Due and Sent tabs should show the
newsletters too; every newsletter is bi-weekly, counted from the latest one
sent; the list should be searchable and sortable.

- **The rule** (`src/lib/newsletter/due.ts`, pure, unit-tested):
  `newsletterDue(lastSentAt, today)`: due 14 days after the latest
  `edition_units.sent_at` (the Cairo day), or now when none was sent.
- **Emails screen**: `listNewsletterStatus("due" | "sent")`
  (`src/features/newsletter-units/status.ts`) reuses the Units list's scoring
  (`needsNewsletter`), so both screens agree on which units are asked for a
  newsletter. The page joins those rows with `case_email_status` and hands
  them to `EmailsTable` (client): search box, sortable headings, first 500.
  A fourth choice, Newsletter, beside Welcome and Work handover.
- **Units list**: "due now" / "next <date>" under Last sent; the count at the
  top is newsletters due, not every unit that has none ticked today.

No migration, no permission change (the Emails screen stays admin and viewer;
units follow their own RLS).

**Menu number (same day, asked by the owner):** the number beside Emails adds
the newsletters due. Scoring every unit is slow, so the layout does not wait
for it: it passes the promise to the menu (`NavCount`, React `use` inside
`Suspense`), which shows the two client emails at once and adds the
newsletters when they arrive. `countDueNewsletters` never throws.

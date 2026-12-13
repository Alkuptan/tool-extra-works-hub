# 064 — Before Delivery newsletter page, monthly rhythm, handover page

Owner, 2026-12-13, with the monthly example of Ancient Hill 34. One pull
request per step.

1. **The Before Delivery page** (0074, DECISIONS 0079): the After Delivery
   design with a time schedule, a "Unit Handing Over" line, a delivery-date
   line, the amount in US dollars, EW Status, one Planned Finish card, EW
   Actual Progress, no Elapsed Time, footer "Monthly Newsletter". Shown on the
   page, the JPG / PDF and the PowerPoint. Older frozen newsletters keep
   their page. Tests: `tests/unit/newsletter/before-delivery.test.ts`;
   `case_figures.test.sql` keeps the two views row for row.
2. **Monthly rhythm**: a Before Delivery unit's newsletter is due a month
   after the last one sent (After Delivery stays 14 days): Newsletters list,
   Emails (Due), Due actions, Help.
3. **Handover page**: the handover email gets a one-page picture in the After
   Delivery design with the photos the PM picks.

Not now: a currency column on cases; a separate cycle for Before Delivery.

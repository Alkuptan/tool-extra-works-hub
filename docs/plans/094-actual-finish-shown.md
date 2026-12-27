# 094: the actual finish date is shown

**Asked (2026-12-27):** "the actual finish date is not present any where
please add it and from the previous files fill it and if the cases was worked
on the system and you have the date of 100% poc make it the actual finish
date."

**Found.** The date is kept (`cases.actual_finish`): loaded from the planning
sheets' "Actual Finish Date", and set by `record_poc` on the day 100% is
saved. It was shown only under Details and money on the case page. On the
live data 2,196 of the 3,265 completed works cases carry it; 1,069 do not,
1,066 of them Before Delivery (RE) and 1,048 legacy. Their 100% came from the
old sheets, not from a person in the tool: the only date the tool has for
them is the day of the sheet that first showed 100% (3 January 2026 for 958
of them), which is not the day the works ended.

**Step 1 (this change): shown.** A choosable column "Actual finish" on the
cases list (sortable, latest first on the first click, empty first on the
third), a column of the Export, and a card on top of the case page beside Max
contractual (the admin clicks it to change it). No database change.

**Step 2 (waits for the owner): filling the 1,069.** Needs the Before
Delivery planning workbook again (it is no longer on this machine) to see
whether it carries a finish date, or the owner's word on what date to use.

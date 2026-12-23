# 087: the invoice value with its tax

**Asked (2026-12-23):** "there are difference in the numbers", with the
December Marina files (Gouna Services invoice 133, OD Real Estate 12-2026,
both re-issued with 14% tax) and the review's totals.

**Found.** The Marina statements carry two values per quotation: the original
and the one after the taxes are added. The contractor works the invoice out on
the second; the review read the first. Gouna Services 133: the file's total is
19,034,970, the review added up 16,697,342. OD 12-2026: 11,620,262 against
10,193,212.

**Change.** `withTax` in `parse.ts`: where a Marina statement has the column
"the value after the taxes are added" (in the headings or the row under
them), that is the value of a line. A file without it reads as before. The
revenue is not touched: it never used the file's value.

**Follows.** "Value in file" is now set against the agreement like for like
(both with tax), so the note "the value in the file is not the agreement" is
left on the lines where the two really differ (an agreement the tool holds at
5% that the contractor now invoices at 14%).

**Not now.** A month already saved keeps the figures it was saved with:
review the files again and save to replace them. The Golf statement has no
such column and is read as before.

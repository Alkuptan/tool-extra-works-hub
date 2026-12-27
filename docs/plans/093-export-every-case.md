# 093: the export gives every case

**Asked (2026-12-27):** "when i export from the cases window, it only export
2000 case, if i want to export more it doesnt export them."

**Was.** One request read up to 2,000 cases (`EXPORT_MOST`) and the sheet
stopped there, with a warning.

**Change.** The browser asks for the export in parts of 500 cases
(`EXPORT_PART`, `exportCases` with `offset`), one after the other, in the
order of the list, until a part comes back short; the button counts the cases
as they arrive. No ceiling, and no single request works out thousands of
schedules (the free hosting plan's limit per request). The total is counted
with the first part only. A case met twice (the list moved while the export
ran) is written once; fewer cases than the list announced gives a warning to
export again.

**Checked.** Test copy: 2,004 cases, the admin's list in two orders, a
filtered list (401) and a PM's (662): the file holds every case, each once.

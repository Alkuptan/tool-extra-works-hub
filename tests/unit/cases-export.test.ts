import { describe, expect, it } from "vitest";
import {
  EXPORT_COLUMNS,
  EXPORT_STANDARD,
  exportGrid,
  pickExportColumns,
} from "@/features/cases/export-columns";
import { latestNote } from "@/features/cases/labels";
import type { CaseListRow } from "@/features/cases/queries";

const row = {
  unit_code: "A-12",
  quotation_id: 55,
  scope_of_work: "Pool",
  status: "in_progress",
  schedule_status: "delayed",
  delayed_days: 12.4,
  pm_names: "A PM",
  contractor: "Builder",
  poc_current: 0.455,
  max_contractual: "2026-12-31",
  notes: "\n[09 Dec 2026 · Admin] Latest\nAn older note",
} as unknown as CaseListRow;

describe("the cases export", () => {
  it("takes the first line of the notes as the latest note", () => {
    expect(latestNote(row.notes)).toBe("[09 Dec 2026 · Admin] Latest");
    expect(latestNote(null)).toBeNull();
    expect(latestNote("  \n ")).toBeNull();
  });

  it("keeps the catalogue's order and falls back to the standard columns", () => {
    expect(pickExportColumns(["note", "unit"]).map((c) => c.key)).toEqual(["unit", "note"]);
    expect(pickExportColumns(["nonsense"]).map((c) => c.key)).toEqual(
      EXPORT_COLUMNS.filter((c) => EXPORT_STANDARD.includes(c.key)).map((c) => c.key),
    );
  });

  it("writes headings, then a row a case, with labels and numbers", () => {
    const grid = exportGrid(
      [row],
      pickExportColumns([
        "unit",
        "status",
        "schedule",
        "delayed_days",
        "progress",
        "note",
        "notes",
      ]),
    );
    expect(grid[0]).toEqual([
      "Unit",
      "Status",
      "Schedule",
      "Delayed days",
      "Progress %",
      "Latest note",
      "All notes",
    ]);
    expect(grid[1]).toEqual([
      "A-12",
      "In progress",
      "Delayed",
      12,
      45.5,
      "[09 Dec 2026 · Admin] Latest",
      row.notes,
    ]);
  });

  it("never offers margin or dry cost", () => {
    expect(EXPORT_COLUMNS.some((c) => /margin|dry/i.test(c.key + c.label))).toBe(false);
  });
});

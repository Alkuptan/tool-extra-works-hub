import { describe, expect, it } from "vitest";
import {
  REVIEW_HEADINGS,
  REVIEW_PROGRESS_COLUMN,
  REVIEW_WIDTHS,
  reviewGrid,
  type ReviewLine,
} from "@/features/contractor-targets/review-sheet";

describe("the contractor invoices review sheet", () => {
  const lines: ReviewLine[] = [
    [
      "GS-209",
      20381,
      "Sample Contractor",
      "209",
      "GS",
      14832,
      "A-1",
      "after_delivery",
      "PM One",
      0.4567,
      "in_progress",
    ],
    ["OD-B77", 301, "Other Co", "B77", "OD", 77, "B-2", "before_delivery", null, 0, "not_started"],
    ["GS-5", null, null, "5", "GS", 5, null, null, "PM Two / PM Three", 1, "completed"],
  ];
  const grid = reviewGrid(lines);

  it("has a heading and a width for every column, the progress where the sheet formats it", () => {
    expect(grid[0]).toEqual(REVIEW_HEADINGS);
    expect(REVIEW_WIDTHS).toHaveLength(REVIEW_HEADINGS.length);
    expect(REVIEW_HEADINGS[REVIEW_PROGRESS_COLUMN]).toBe("PM progress now");
    for (const row of grid) expect(row).toHaveLength(REVIEW_HEADINGS.length);
  });
  it("carries the quotation, contractor, serial, system and the PM progress, both streams", () => {
    expect(grid[1]).toEqual([
      "GS-209",
      20381,
      "Sample Contractor",
      209,
      "GS",
      14832,
      "A-1",
      "After Delivery",
      "PM One",
      0.4567,
      "In progress",
    ]);
    expect(grid[2][3]).toBe("B77");
    expect(grid[2][4]).toBe("OD");
    expect(grid[2][7]).toBe("Before Delivery");
    expect(grid[2][9]).toBe(0);
  });
  it("names a case with no stream and keeps blanks blank", () => {
    expect(grid[3][7]).toBe("Stream not set");
    expect(grid[3][1]).toBeNull();
    expect(grid[3][2]).toBeNull();
    expect(grid[3][10]).toBe("Completed");
  });
});

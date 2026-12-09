import { describe, expect, it } from "vitest";
import { cellSortValue, sortRows } from "@/lib/sort";

describe("what a cell is worth when a list is sorted by its column", () => {
  it("reads amounts, percentages and counts as numbers", () => {
    expect(cellSortValue("EGP 1,250,000")).toBe(1250000);
    expect(cellSortValue("1,250,000")).toBe(1250000);
    expect(cellSortValue("+3.5%")).toBe(3.5);
    expect(cellSortValue("-12%")).toBe(-12);
    expect(cellSortValue("35%")).toBe(35);
    expect(cellSortValue("28")).toBe(28);
    expect(cellSortValue("12 days")).toBe(12);
  });

  it("reads the tool's dates as days, so they sort by time and not by spelling", () => {
    const days = ["09 Dec 2026", "12 Sept 2026", "01 Jan 2027", "2026-03-05", "Dec 2026"].map(
      (text) => cellSortValue(text) as number,
    );
    for (const day of days) expect(typeof day).toBe("number");
    expect(days[1]!).toBeLessThan(days[0]!); // September before December
    expect(days[0]!).toBeLessThan(days[2]!);
    expect(days[3]!).toBeLessThan(days[1]!);
    expect(cellSortValue("08 Dec 2026, 16:34")).toBe(cellSortValue("08 Dec 2026"));
  });

  it("takes a dash or nothing as a blank, and keeps names as text", () => {
    expect(cellSortValue("—")).toBeNull();
    expect(cellSortValue("  ")).toBeNull();
    expect(cellSortValue(null)).toBeNull();
    expect(cellSortValue("North Bay")).toBe("North Bay");
    expect(cellSortValue("GS-7000001")).toBe("GS-7000001");
    expect(cellSortValue("Tuban 1")).toBe("Tuban 1");
  });

  it("sorts a column of cells with the blanks at the bottom both ways", () => {
    const cells = ["35%", "—", "5%", "100%", ""].map((text) => ({ text, v: cellSortValue(text) }));
    expect(sortRows(cells, (c) => c.v, "asc").map((c) => c.text)).toEqual([
      "5%",
      "35%",
      "100%",
      "—",
      "",
    ]);
    expect(sortRows(cells, (c) => c.v, "desc").map((c) => c.text)).toEqual([
      "100%",
      "35%",
      "5%",
      "—",
      "",
    ]);
  });
});

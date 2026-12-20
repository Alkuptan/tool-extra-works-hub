import { describe, expect, it } from "vitest";
import { sheetName, targetSheets, type TargetExportRow } from "@/features/targets/export";

const row = (over: Partial<TargetExportRow>): TargetExportRow => ({
  pm: "Nouran Amer",
  unit: "CY-10",
  caseRef: "GS-1",
  scope: "Pergola",
  stream: "After Delivery",
  contractor: "RSC Golf",
  deadline: "2026-12-20",
  invoiceEgp: 1000,
  start: 0.2,
  toAdd: 0.3,
  target: 0.5,
  now: 0.4,
  targetEgp: 300,
  achievedEgp: 200,
  contractorTarget: 0.6,
  contractorNow: 0.5,
  ...over,
});

describe("the targets workbook", () => {
  it("a PM's own list is one sheet: title, headings, the cases, a total", () => {
    const sheets = targetSheets(
      [row({}), row({ unit: "CY-2", caseRef: "GS-2" })],
      "December 2026",
      false,
    );
    expect(sheets.map((s) => s.name)).toEqual(["My targets"]);
    const s = sheets[0]!;
    expect(s.rows[0]).toEqual(["My targets — December 2026"]);
    expect(s.rows[1]![0]).toBe("PM");
    expect(s.rows).toHaveLength(5);
    // sorted by unit, numbers in order
    expect(s.rows[2]![1]).toBe("CY-2");
    const total = s.rows[4]!;
    expect(total[0]).toBe("Total");
    expect(total[1]).toBe("2 cases");
    expect(total[7]).toBe(2000);
    expect(total[15]).toBe(600);
    expect(total[16]).toBe(400);
    expect(total[17]).toBe(-200);
    expect(total[12]).toBeCloseTo(-0.1, 6);
    // a difference column on each line
    expect(s.rows[2]![12]).toBeCloseTo(-0.1, 6);
    expect(s.rows[2]![17]).toBe(-100);
  });

  it("everyone's is a summary by PM, every case, then a sheet per PM", () => {
    const sheets = targetSheets(
      [
        row({}),
        row({
          pm: "Adham Ibrahim",
          unit: "AH-1",
          caseRef: "GS-3",
          invoiceEgp: 3000,
          now: 0.5,
          achievedEgp: 900,
          targetEgp: 900,
        }),
        row({
          pm: "Adham Ibrahim",
          unit: "AH-2",
          caseRef: "GS-4",
          contractorTarget: null,
          contractorNow: null,
        }),
      ],
      "December 2026",
      true,
    );
    expect(sheets.map((s) => s.name)).toEqual([
      "By PM",
      "All cases",
      "Adham Ibrahim",
      "Nouran Amer",
    ]);
    const summary = sheets[0]!;
    expect(summary.rows[2]!.slice(0, 3)).toEqual(["Adham Ibrahim", 2, 4000]);
    expect(summary.rows[3]!.slice(0, 3)).toEqual(["Nouran Amer", 1, 1000]);
    expect(summary.rows[4]!.slice(0, 3)).toEqual(["Total", 3, 5000]);
    // progress weighted by invoice amount: (0.5×3000 + 0.4×1000) / 4000
    expect(summary.rows[2]![5]).toBeCloseTo(0.475, 6);
    const all = sheets[1]!;
    expect(all.rows.slice(2, 5).map((r) => r[0])).toEqual([
      "Adham Ibrahim",
      "Adham Ibrahim",
      "Nouran Amer",
    ]);
    expect(all.rows[3]![13]).toBeNull();
    expect(sheets[2]!.rows).toHaveLength(5);
  });

  it("two streams get a sub-total each above the total, After Delivery first", () => {
    const rows = [
      row({ caseRef: "GS-1", stream: "Before Delivery", targetEgp: 100, achievedEgp: 40 }),
      row({ caseRef: "GS-2", stream: "After Delivery", targetEgp: 300, achievedEgp: 200 }),
      row({ caseRef: "GS-3", stream: "After Delivery", targetEgp: 50, achievedEgp: 80 }),
    ];
    const [mine] = targetSheets(rows, "December 2026", false);
    const tail = mine!.rows.slice(-3);
    expect(tail.map((r) => [r[0], r[1], r[15], r[16], r[17]])).toEqual([
      ["After Delivery total", "2 cases", 350, 280, -70],
      ["Before Delivery total", "1 case", 100, 40, -60],
      ["Total", "3 cases", 450, 320, -130],
    ]);
    // everyone's: the summary by PM carries the same two lines
    const [summary, all] = targetSheets(rows, "December 2026", true);
    expect(summary!.rows.slice(-3).map((r) => [r[0], r[1], r[9]])).toEqual([
      ["After Delivery total", 2, -70],
      ["Before Delivery total", 1, -60],
      ["Total", 3, -130],
    ]);
    expect(all!.rows.at(-3)![0]).toBe("After Delivery total");
    // one stream only: the total says it already
    const [one] = targetSheets(rows.slice(1), "December 2026", false);
    expect(one!.rows.at(-2)![0]).not.toMatch(/total$/);
  });

  it("an empty month still gives a readable sheet", () => {
    const s = targetSheets([], "December 2026", false)[0]!;
    expect(s.rows).toHaveLength(3);
    expect(s.rows[2]![1]).toBe("0 cases");
    expect(s.rows[2]![11]).toBeNull();
  });

  it("makes tab names Excel accepts, without repeats", () => {
    const taken = new Set<string>(["all cases"]);
    expect(sheetName("Omar Zaky / Ahmed Shahbour", taken)).toBe("Omar Zaky   Ahmed Shahbour");
    expect(sheetName("All cases", taken)).toBe("All cases (2)");
    expect(sheetName("A".repeat(40), taken)).toHaveLength(31);
    expect(sheetName("A".repeat(40), taken)).toBe(`${"A".repeat(27)} (2)`);
  });
});

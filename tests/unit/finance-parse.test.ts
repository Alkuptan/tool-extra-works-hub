import { describe, expect, it } from "vitest";
import {
  FinanceFileError,
  asOfFromFileName,
  parseGs,
  parseRe,
  pickSheet,
} from "@/features/finance/parse";

// Shaped like the real files of 1 Nov / 31 Oct 2026.
const gs = [
  ["ID Inv.", "Inv.Amunt", "Date", "Client id", "Description", "Unit", "Inv.", "Amount Remaining"],
  [2279, 262500, new Date(2019, 7, 31), "11577", "Shahen Hussein", "FD29", "2279", 157500],
  [11372, 780695.88, new Date(2026, 9, 31), 17516, "Ahmad Sabbah", "GV-51", 11372, 780695.88],
  [null, null, null, null, null, null, null, null],
  [null, null, "Total After Delevery", null, null, null, null, 938195.88],
];

const months = (from: number, n: number) =>
  Array.from({ length: n }, (_, i) => new Date(2026, from + i, 1));
const re = [
  // the group headings sit over the first month of each group, as in the file
  [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    "POC",
    null,
    null,
    "Revenue",
    null,
    null,
    null,
  ],
  [
    "Quotation #",
    "des",
    "Unit #",
    null,
    " Currency",
    "Quotation Value $",
    "Equivalent EGP",
    "Discount",
    "Deferrd Revenue EX",
    ...months(8, 3),
    ...months(8, 3),
    "Balance",
  ],
  [178, null, "CY-33", null, "USD", 800, 12585.6, 0, 12585.6, 1, 1, 1, 0, 0, 0, 0],
  [2001, null, "NB-073", null, "EGP", 0, 1000000, 0, 1000000, 0.1, 0.25, null, 0, 0, 0, 750000],
  [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    -21521689,
  ],
];

describe("pickSheet", () => {
  it("finds the GS tab and the E.WORK tab whatever its year", () => {
    expect(pickSheet(["GS Deferred", "OWEST Deferred"])).toEqual({
      name: "GS Deferred",
      system: "GS",
    });
    expect(pickSheet(["Sheet2", "E.WORK 2026"])).toEqual({ name: "E.WORK 2026", system: "RE" });
    expect(pickSheet(["Sheet1"])).toBeNull();
  });
});

describe("parseGs", () => {
  const parsed = parseGs(gs);
  it("reads every invoice row and skips blanks and the total row", () => {
    expect(parsed.lines.map((l) => l.key)).toEqual([2279, 11372]);
    expect(parsed.totalRemaining).toBeCloseTo(938195.88, 2);
    expect(parsed.lines[0]).toMatchObject({
      amount: 262500,
      remaining: 157500,
      unit: "FD29",
      date: "2019-08-31",
    });
  });
  it("refuses a file without the remaining column", () => {
    expect(() => parseGs([["ID Inv.", "Inv.Amunt"]])).toThrow(FinanceFileError);
  });
  it("refuses the same invoice twice", () => {
    expect(() => parseGs([...gs.slice(0, 2), gs[1]!])).toThrow(/appears twice/);
  });
});

describe("parseRe", () => {
  const parsed = parseRe(re);
  it("takes each quotation's latest finance POC and its balance", () => {
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[1]).toMatchObject({
      key: 2001,
      amount: 1000000,
      poc: 0.25,
      remaining: 750000,
    });
    expect(parsed.open).toBe(1);
  });
  it("reports the latest month that has finance POC", () => {
    expect(parsed.pocMonth).toBe("2026-11-01");
  });
});

describe("asOfFromFileName", () => {
  it("reads both ways the files are named", () => {
    expect(asOfFromFileName("AD Deferred as of Nov 01, 2026.xlsx")).toBe("2026-11-01");
    expect(asOfFromFileName("Extra Work Deferred revenue analysis as of 31Oct 2026.xlsx")).toBe(
      "2026-10-31",
    );
    expect(asOfFromFileName("finance.xlsx")).toBeNull();
  });
});

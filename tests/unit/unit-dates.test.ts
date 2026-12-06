import { describe, expect, it } from "vitest";
import { compareDatesSheet, readDatesSheet, type UnitDatesRow } from "@/features/units/dates";
import { setUnitDatesSchema } from "@/features/units/schema";

const HEAD = [
  "Unit",
  "Project",
  "Contractual delivery date",
  "Readiness date",
  "Handover date",
  "Legacy unit",
  "Cases",
];
const unit = (unitCode: string, over: Partial<UnitDatesRow> = {}): UnitDatesRow => ({
  unitCode,
  deliveryDate: "",
  readinessDate: "",
  handoverDate: "",
  legacy: false,
  cases: 0,
  ...over,
});

describe("the unit dates sheet", () => {
  it("reads dates typed as Excel dates, ISO text or day/month/year", () => {
    const read = readDatesSheet([
      HEAD,
      ["A-1", "X", 46447, "2027-03-05", "7/3/2027", "", 2],
      ["A-2", "", "", "", "", "yes", 0],
      ["", "", 46447, "", "", "", ""],
      ["a-1", "", "", "", "", "", ""],
    ]);
    expect(read.problem).toBeNull();
    expect(read.rows).toEqual([
      {
        unitCode: "A-1",
        deliveryDate: "2027-03-01",
        readinessDate: "2027-03-05",
        handoverDate: "2027-03-07",
        legacy: false,
      },
      { unitCode: "A-2", deliveryDate: "", readinessDate: "", handoverDate: "", legacy: true },
    ]);
  });

  it("names what is not a date and leaves that unit out", () => {
    const read = readDatesSheet([HEAD, ["A-1", "", "soon", "", "", "", ""]]);
    expect(read.rows).toEqual([]);
    expect(read.bad).toEqual([
      { unitCode: "A-1", field: "Contractual delivery date", value: "soon" },
    ]);
  });

  it("asks for its headings", () => {
    expect(readDatesSheet([["Unit", "Delivery"]]).problem).toMatch(/needs the headings/);
  });

  it("changes only what differs, adds new units, and marks units with cases left out as legacy", () => {
    const current = [
      unit("A-1", { deliveryDate: "2027-03-01", cases: 2 }),
      unit("A-2", { handoverDate: "2026-01-10", cases: 1 }),
      unit("A-3", { cases: 4 }),
      unit("A-4", { cases: 0 }),
      unit("A-5", { cases: 3, legacy: true }),
    ];
    const missing = [{ unitCode: "OLD-9", cases: 5 }];
    const uploaded = [
      unit("a-1", { deliveryDate: "2027-03-01" }), // the same
      unit("A-2", { handoverDate: "" }), // cleared
      unit("NEW-1", { deliveryDate: "2028-01-01" }),
    ];
    const result = compareDatesSheet(current, missing, uploaded);
    expect(
      result.changes.map((c) => ({
        unitCode: c.unitCode,
        handoverDate: c.handoverDate,
        legacy: c.legacy,
      })),
    ).toEqual([{ unitCode: "A-2", handoverDate: "", legacy: false }]);
    expect(result.added).toEqual([
      { unitCode: "NEW-1", deliveryDate: "2028-01-01", legacy: false },
    ]);
    // A-3 has cases and is left out; A-4 has none; A-5 is legacy already; OLD-9 is on cases only
    expect(result.toLegacy.map((c) => c.unitCode)).toEqual(["A-3", "OLD-9"]);
    expect(result.toLegacy.every((c) => c.legacy && c.deliveryDate === undefined)).toBe(true);
  });

  it("the Legacy column sets and clears the tag", () => {
    const current = [unit("A-1", { cases: 1, legacy: true }), unit("A-2", { cases: 1 })];
    const result = compareDatesSheet(current, [], [unit("A-1"), unit("A-2", { legacy: true })]);
    expect(result.changes.map((c) => [c.unitCode, c.legacy])).toEqual([
      ["A-1", false],
      ["A-2", true],
    ]);
    expect(result.toLegacy).toEqual([]);
  });

  it("the upload takes dates or an empty text, a legacy flag and a note", () => {
    const ok = {
      rows: [{ unitCode: "A-1", deliveryDate: "2027-03-01", legacy: false }],
      note: "sheet",
    };
    expect(setUnitDatesSchema.safeParse(ok).success).toBe(true);
    expect(
      setUnitDatesSchema.safeParse({
        ...ok,
        rows: [{ unitCode: "A-1", handoverDate: "", legacy: true }],
      }).success,
    ).toBe(true);
    expect(
      setUnitDatesSchema.safeParse({
        ...ok,
        rows: [{ unitCode: "A-1", deliveryDate: "1/3/2027", legacy: false }],
      }).success,
    ).toBe(false);
    expect(setUnitDatesSchema.safeParse({ ...ok, note: " " }).success).toBe(false);
    expect(setUnitDatesSchema.safeParse({ ...ok, rows: [] }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  UnitFileError,
  detectUnitSource,
  excelDate,
  parseUnitWorkbook,
} from "@/features/units/parse";

const SALES_HEAD = [
  "Project",
  "Unit",
  "Delivery Date",
  "Phase",
  "Tier",
  "Old Unit",
  "Unit Type",
  "Category",
  "Sub Status",
  "Contract Date",
  "Total Land Area",
  "Built Up Area (Unit) (Units)",
  "Footprint",
  "Delivery %",
  "Old Delivery Date",
  "Design Type",
  "Garden",
  "Bedrooms",
  "Surrounding",
  "Grace Period",
  "Finishing",
];
const sale = (unit: unknown, contract: number, delivery: unknown = "") => {
  const r: unknown[] = new Array(21).fill(null);
  r[0] = "Tuban";
  r[1] = unit;
  r[2] = delivery;
  r[8] = "Contracted";
  r[9] = contract;
  r[11] = 242;
  r[19] = 6.05;
  return r;
};

describe("excelDate", () => {
  it("reads Excel serials as calendar dates, dropping the time", () => {
    expect(excelDate(46295)).toBe("2026-09-30");
    expect(excelDate(45772.5)).toBe("2025-04-25");
    // A hair before midnight is spreadsheet noise for the next day.
    expect(excelDate(45772.9999999)).toBe("2025-04-26");
    expect(excelDate(45773 - 1e-9)).toBe("2025-04-26");
  });
  it("reads d/m/yyyy and ISO text; anything else is blank", () => {
    expect(excelDate("3/11/2026")).toBe("2026-11-03");
    expect(excelDate("2026-11-03")).toBe("2026-11-03");
    expect(excelDate("")).toBeUndefined();
    expect(excelDate("soon")).toBeUndefined();
  });
});

describe("detectUnitSource", () => {
  it("recognises each workbook by its tabs", () => {
    expect(detectUnitSource(["Reserved", "2021 and above", "2020 and Below"])).toBe("sales");
    expect(detectUnitSource(["Finalized HOs", "2024", "2025", "Forecast"])).toBe("handovers");
    expect(detectUnitSource(["Readiness", "Sales Sheet", "QC snag lists"])).toBe("readiness");
    expect(detectUnitSource(["GS Deferred"])).toBeNull();
  });
});

describe("parseUnitWorkbook", () => {
  it("All Sales: skips blank and 0 units, leaves blanks out, keeps the later contract", () => {
    const tabs: Record<string, unknown[][]> = {
      Reserved: [SALES_HEAD, [null, 0, ""]],
      "2021 and above": [SALES_HEAD, sale(" TU1-25 ", 46295, 47026), sale("TU1-26", 46000)],
      "2020 and Below": [SALES_HEAD, sale("tu1-25", 40000, 41000)],
    };
    const p = parseUnitWorkbook(Object.keys(tabs), (n) => tabs[n]!);
    expect(p.source).toBe("sales");
    expect(p.rows).toHaveLength(2);
    expect(p.repeated).toBe(1);
    const tu25 = p.rows.find((r) => r.unit === "TU1-25")!;
    expect(tu25).toMatchObject({
      project: "Tuban",
      contract_date: "2026-09-30",
      delivery_date: "2028-09-30",
      built_up_area: "242",
      grace_period: "6.05",
      sales_status: "Contracted",
    });
    expect(p.rows.find((r) => r.unit === "TU1-26")).not.toHaveProperty("delivery_date");
  });

  it("handovers: matches the adjusted code; the latest handover wins across year tabs", () => {
    const head = [
      "HON Date",
      "By",
      "Project",
      "Unit Number",
      "Unit Code (adjusted)",
      "Client",
      "Status\n(Handover/Snag List/…)",
      "First Visit",
      "",
      "",
      "",
      "",
      "",
      "",
      "HO Date",
    ];
    const row = (unit: string, hon: number, status: string, ho: number | null) => {
      const r: unknown[] = new Array(15).fill(null);
      r[0] = hon;
      r[3] = "old";
      r[4] = unit;
      r[6] = status;
      r[14] = ho;
      return r;
    };
    const tabs: Record<string, unknown[][]> = {
      "2024": [head, row("CY-1", 45000, "Snag List", null)],
      "2025": [
        ["HON", ...head.slice(1)],
        row("CY-1", 45000, "Handover", 45500),
        row("CY-2", 45100, "Booked", null),
      ],
      Forecast: [["Project", "Unit"]],
    };
    const p = parseUnitWorkbook(Object.keys(tabs), (n) => tabs[n]!);
    expect(p.source).toBe("handovers");
    expect(p.tabs).toEqual(["2024", "2025"]);
    expect(p.rows.find((r) => r.unit === "CY-1")).toMatchObject({
      cr_status: "Handover",
      handover_date: "2024-07-27",
    });
    expect(p.rows.find((r) => r.unit === "CY-2")).not.toHaveProperty("handover_date");
  });

  it("Ready Units: finds the Readiness6 table below the summary rows", () => {
    const tabs: Record<string, unknown[][]> = {
      Readiness: [
        [],
        [null, null, 61, null, 16405],
        [
          null,
          "Projects",
          "Unit",
          "Unit Type",
          "BUA",
          "Readiness Date",
          "Contract Delivery Date",
          "VAR",
          "Status",
          "QC Snag List Start Date",
        ],
        [null, "Ancient Hill", "AH-1", "Villa", 300, 45382, 45279, -103, "Ready on time", 45292],
        [null, "Ancient Hill", "AH-2", "Villa", 300, null, 45279, 0, "unsold", null],
      ],
      "Sales Sheet": [],
    };
    const p = parseUnitWorkbook(Object.keys(tabs), (n) => tabs[n]!);
    expect(p.rows).toEqual([
      {
        unit: "AH-1",
        readiness_date: "2024-03-31",
        snag_start_date: "2024-01-01",
        pm_status: "Ready on time",
      },
      { unit: "AH-2", pm_status: "unsold" },
    ]);
  });

  it("reads the Inventory Compiled Sheet under its summary line: unit, project, area", () => {
    const tabs: Record<string, unknown[][]> = {
      "Inventory Compiled Sheet": [
        [null, 8, 68, 0, 1208],
        ["Projects", "Building", "Unit", "Unit Type", "Land Area", "Footprint", "BUA", "Offers"],
        ["Tuban 1 TH", "TU1-01", "TU1-01A", "3BED", 298, 97, 162, "Standard"],
        ["Tuban 1 TH", "TU1-01", "TU1-01B", "3BED", 293, 96, null, "Standard"],
      ],
      Sheet1: [],
      REF: [],
    };
    expect(detectUnitSource(Object.keys(tabs))).toBe("inventory");
    // All Sales has an "Inventory" tab of its own: it stays All Sales
    expect(detectUnitSource(["Reserved", "2021 and above", "Inventory"])).toBe("sales");
    const p = parseUnitWorkbook(Object.keys(tabs), (n) => tabs[n]!);
    expect(p.source).toBe("inventory");
    expect(p.rows).toEqual([
      { unit: "TU1-01A", project: "Tuban 1 TH", built_up_area: "162" },
      { unit: "TU1-01B", project: "Tuban 1 TH" },
    ]);
  });

  it("refuses a workbook that is none of the three", () => {
    expect(() => parseUnitWorkbook(["Sheet1"], () => [])).toThrow(UnitFileError);
  });
});

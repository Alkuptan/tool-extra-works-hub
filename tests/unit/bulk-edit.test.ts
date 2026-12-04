import { describe, expect, it } from "vitest";
import { bulkSaveSchema } from "@/features/cases/schema";
import {
  days,
  isoDate,
  pickBook,
  sheetPmNames,
  sheetStatus,
  sheetStream,
  toRow,
} from "../../scripts/sheet-update-rows";

const id = "33333333-0000-4000-8000-000000000001";
const pm = "44444444-0000-4000-8000-000000000001";

describe("bulk save", () => {
  const base = { changes: [], assignments: [], newCases: [], note: "Monthly reshuffle" };
  it("needs something to save and a note", () => {
    expect(bulkSaveSchema.safeParse(base).success).toBe(false);
    const one = { ...base, assignments: [{ caseId: id, pmId: pm }] };
    expect(bulkSaveSchema.safeParse(one).success).toBe(true);
    expect(bulkSaveSchema.safeParse({ ...one, note: " " }).success).toBe(false);
  });
  it("changes only the grid's fields", () => {
    const change = (field: string) => ({ ...base, changes: [{ caseId: id, field, value: "1" }] });
    expect(bulkSaveSchema.safeParse(change("duration_days")).success).toBe(true);
    expect(bulkSaveSchema.safeParse(change("scope_of_work")).success).toBe(true);
    expect(bulkSaveSchema.safeParse(change("dry_cost_egp")).success).toBe(false);
    expect(bulkSaveSchema.safeParse(change("client_email")).success).toBe(false);
  });
  it("a new row needs a unit, a stream and an amount", () => {
    const row = {
      financeSystem: "GS",
      unitCode: "CY-1",
      stream: "after_delivery",
      amountBeforeVat: "1000",
      quotationId: "",
      invoicePaidOn: "",
      scopeOfWork: "",
      contractualDurationDays: "",
      durationDays: "",
      pmId: "",
    };
    expect(bulkSaveSchema.safeParse({ ...base, newCases: [row] }).success).toBe(true);
    expect(
      bulkSaveSchema.safeParse({ ...base, newCases: [{ ...row, unitCode: "" }] }).success,
    ).toBe(false);
    expect(bulkSaveSchema.safeParse({ ...base, newCases: [{ ...row, stream: "" }] }).success).toBe(
      false,
    );
    expect(
      bulkSaveSchema.safeParse({ ...base, newCases: [{ ...row, amountBeforeVat: "x" }] }).success,
    ).toBe(false);
  });
});

describe("planning sheet rows", () => {
  it("reads everyone the Assigned PM cell names, fixing a known misspelling", () => {
    expect(sheetPmNames("Clara Ayman")).toEqual(["Clara Ayman"]);
    expect(sheetPmNames("Mostafa Essam /Engy Fakhry")).toEqual(["Mostafa Essam", "Engy Fakhry"]);
    expect(sheetPmNames("Moahmed Moatasem / Engy Fakhry")).toEqual([
      "Mohamed Moatasem",
      "Engy Fakhry",
    ]);
    expect(sheetPmNames(null)).toEqual([]);
    expect(sheetPmNames(" A / a /A ")).toEqual(["A", "a"]);
  });
  it("tells the After Delivery workbook from the Before Delivery one by its tabs", () => {
    expect(pickBook(["Dashboard", "Main ", "Lists"])).toMatchObject({
      tab: "Main ",
      headerRow: 0,
      system: "GS",
    });
    expect(pickBook(["Planning", "Agreement"])).toMatchObject({
      tab: "Planning",
      headerRow: 2,
      system: "RE",
    });
    expect(pickBook(["Sheet1"])).toBeNull();
  });
  it("reads a Before Delivery row, which has no duration or start columns", () => {
    const row = toRow({
      "Invoice #": 1838,
      EW: "Before delivery",
      "Scope of work": "Outdoor Room",
      "Assigned PM": "Omar Zaky / Ahmed Shahbour",
      "Project Status": "On Track",
      "Progress % Current": 0.35,
      Zone: "Sabina",
    });
    expect(row).toMatchObject({ invoice_id: "1838", pm_name: "Omar Zaky", poc: "0.35" });
    expect(row?.fields).toMatchObject({
      stream: "before_delivery",
      status: "in_progress",
      duration_days: "",
      actual_start: "",
    });
  });
  it("reads real dates only", () => {
    expect(isoDate(new Date(2026, 10, 9))).toBe("2026-11-09");
    expect(isoDate("DELAYED")).toBe("");
    expect(isoDate(new Date(1899, 11, 30))).toBe("");
    expect(isoDate(null)).toBe("");
  });
  it("reads durations as whole days above zero", () => {
    expect(days(90)).toBe("90");
    expect(days("60")).toBe("60");
    expect(days(0)).toBe("");
    expect(days(-10)).toBe("");
    expect(days(null)).toBe("");
  });
  it("maps the sheet's status; Hold and Fees are left alone", () => {
    expect(sheetStatus("Completed", 1)).toBe("completed");
    expect(sheetStatus("Not Started", 0)).toBe("not_started");
    expect(sheetStatus("In Progress ", 0.4)).toBe("in_progress");
    expect(sheetStatus("In Progress", 1)).toBe("completed");
    expect(sheetStatus("Hold", 0.2)).toBe("");
    expect(sheetStatus("Fees", null)).toBe("");
    expect(sheetStream(" After Delivery")).toBe("after_delivery");
    expect(sheetStream("Destinations")).toBe("");
  });
  it("builds a row: first PM name, rounded progress, no row without an invoice", () => {
    const row = toRow({
      "Invoice #": 11386,
      "Assigned PM": "Nesma Abdelaziz / Nada Samy",
      "Progress % Current": 0.756789,
      EW: "After Delivery",
      "Scope of work": " Landscape ",
      "Contractual Duration": 70,
      "Project Status": "In Progress",
    });
    expect(row).toMatchObject({
      invoice_id: "11386",
      pm_name: "Nesma Abdelaziz",
      poc: "0.7568",
      fields: {
        stream: "after_delivery",
        scope_of_work: "Landscape",
        contractual_duration_days: "70",
        status: "in_progress",
        zone: "",
      },
    });
    expect(toRow({ "Invoice #": null })).toBeNull();
  });
});

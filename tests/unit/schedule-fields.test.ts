import { describe, expect, it } from "vitest";
import { adminUpdateFieldSchema, caseFiltersSchema } from "@/features/cases/schema";
import { addHolidaySchema, removeHolidaySchema } from "@/features/holidays/schema";

const id = "33333333-0000-4000-8000-000000000001";

describe("All cases sort and filters", () => {
  it("accepts the sortable columns and both directions", () => {
    for (const sort of ["invoice_date", "status", "schedule_status", "delayed_days"]) {
      expect(caseFiltersSchema.safeParse({ sort, dir: "asc" }).success).toBe(true);
      expect(caseFiltersSchema.safeParse({ sort, dir: "desc" }).success).toBe(true);
    }
  });
  it("refuses a column that is not sortable, so the URL cannot order by anything", () => {
    expect(caseFiltersSchema.safeParse({ sort: "client_email" }).success).toBe(false);
    expect(caseFiltersSchema.safeParse({ sort: "invoice_date", dir: "up" }).success).toBe(false);
  });
  it("takes an invoice date range as ISO dates only", () => {
    expect(caseFiltersSchema.safeParse({ from: "2026-01-01", to: "2026-03-31" }).success).toBe(
      true,
    );
    expect(caseFiltersSchema.safeParse({ from: "01/01/2026" }).success).toBe(false);
  });
  it("filters by a known schedule index only", () => {
    expect(caseFiltersSchema.safeParse({ sched: "behind" }).success).toBe(true);
    // "late" is behind and delayed together (plan 045)
    expect(caseFiltersSchema.safeParse({ sched: "late" }).success).toBe(true);
    expect(caseFiltersSchema.safeParse({ sched: "tardy" }).success).toBe(false);
  });
});

describe("planned dates set by hand", () => {
  it("are admin fields that need a note", () => {
    const base = { caseId: id, field: "planned_start_set", value: "2026-12-01" };
    expect(
      adminUpdateFieldSchema.safeParse({ ...base, note: "Client asked to start later" }).success,
    ).toBe(true);
    expect(adminUpdateFieldSchema.safeParse({ ...base, note: "" }).success).toBe(false);
    expect(
      adminUpdateFieldSchema.safeParse({ ...base, field: "planned_finish_set", note: "Agreed" })
        .success,
    ).toBe(true);
  });
  it("leave the calculated fields out of reach", () => {
    const base = { caseId: id, value: "2026-12-01", note: "try" };
    expect(adminUpdateFieldSchema.safeParse({ ...base, field: "planned_start" }).success).toBe(
      false,
    );
    expect(adminUpdateFieldSchema.safeParse({ ...base, field: "max_planned" }).success).toBe(false);
  });
});

describe("holiday schemas", () => {
  it("need a real date", () => {
    expect(addHolidaySchema.safeParse({ day: "2026-12-25", name: "Christmas" }).success).toBe(true);
    expect(addHolidaySchema.safeParse({ day: "" }).success).toBe(false);
    expect(removeHolidaySchema.safeParse({ day: "next friday" }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { logEntrySchema, removeLogEntrySchema } from "@/features/case-log/schema";
import { dashboardFiltersSchema } from "@/features/dashboard/schema";
import { saveMonthlyFiguresSchema } from "@/features/monthly-figures/schema";

const caseId = "33333333-0000-4000-8000-000000000001";
const blankStream = { revenue: "", revenueTarget: "", salesTarget: "", deferred: "" };

describe("dashboard filters", () => {
  it("fall back to After Delivery and drop values that make no sense", () => {
    const f = dashboardFiltersSchema.parse({ stream: "x", year: "abc", month: "13", pm: "nope" });
    expect(f).toMatchObject({
      stream: "after_delivery",
      year: undefined,
      month: undefined,
      pm: undefined,
    });
  });
  it("keep the ones that do", () => {
    const f = dashboardFiltersSchema.parse({
      stream: "before_delivery",
      year: "2026",
      month: "3",
      zone: "North Bay",
    });
    expect(f).toMatchObject({ stream: "before_delivery", year: 2026, month: 3, zone: "North Bay" });
  });
});

describe("monthly figures", () => {
  const base = {
    month: "2026-10-01",
    afterDelivery: blankStream,
    beforeDelivery: blankStream,
    gpRevenue: "",
    cogs: "",
    products: [],
  };
  it("accept blanks as 'not entered'", () => {
    expect(saveMonthlyFiguresSchema.safeParse(base).success).toBe(true);
  });
  it("refuse negative amounts", () => {
    const bad = { ...base, afterDelivery: { ...blankStream, revenue: "-5" } };
    expect(saveMonthlyFiguresSchema.safeParse(bad).success).toBe(false);
  });
  it("need a month's first day", () => {
    expect(saveMonthlyFiguresSchema.safeParse({ ...base, month: "2026-10-15" }).success).toBe(
      false,
    );
  });
});

describe("case log", () => {
  it("knows the four kinds only", () => {
    expect(logEntrySchema.safeParse({ caseId, kind: "update", on: "2026-11-01" }).success).toBe(
      true,
    );
    expect(logEntrySchema.safeParse({ caseId, kind: "complaint", on: "2026-11-01" }).success).toBe(
      false,
    );
  });
  it("needs a reason to remove an entry", () => {
    expect(removeLogEntrySchema.safeParse({ id: caseId, note: "" }).success).toBe(false);
    expect(removeLogEntrySchema.safeParse({ id: caseId, note: "Wrong unit" }).success).toBe(true);
  });
});

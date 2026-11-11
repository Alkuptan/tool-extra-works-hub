import { describe, expect, it } from "vitest";
import {
  currentMonthInCairo,
  monthFromParam,
  overrideTargetSchema,
  setRequirementSchema,
} from "@/features/targets/schema";

const caseId = "33333333-0000-4000-8000-000000000001";

describe("months", () => {
  it("reads ?month=2026-12 and ignores anything else", () => {
    expect(monthFromParam("2026-12", "2026-11-01")).toBe("2026-12-01");
    expect(monthFromParam("2026-13", "2026-11-01")).toBe("2026-11-01");
    expect(monthFromParam(undefined, "2026-11-01")).toBe("2026-11-01");
  });
  it("takes the month in Cairo, not the server's clock", () => {
    // 31 Oct 2026, 23:30 UTC is already 1 November in Cairo (UTC+2)
    expect(currentMonthInCairo(new Date("2026-10-31T23:30:00Z"))).toBe("2026-11-01");
  });
});

describe("requirement", () => {
  it("is 0 or more, for a known stream and a month's first day", () => {
    expect(
      setRequirementSchema.safeParse({
        month: "2026-12-01",
        stream: "after_delivery",
        amount: "60000000",
      }).success,
    ).toBe(true);
    expect(
      setRequirementSchema.safeParse({ month: "2026-12-01", stream: "after_delivery", amount: -1 })
        .success,
    ).toBe(false);
    expect(
      setRequirementSchema.safeParse({ month: "2026-12-15", stream: "after_delivery", amount: 1 })
        .success,
    ).toBe(false);
  });
});

describe("override", () => {
  it("is points between 0 and 100, or empty to clear, always with a note", () => {
    const base = { month: "2026-12-01", caseId, note: "Agreed with PM" };
    expect(overrideTargetSchema.safeParse({ ...base, points: "12.5" }).success).toBe(true);
    expect(overrideTargetSchema.safeParse({ ...base, points: "" }).success).toBe(true);
    expect(overrideTargetSchema.safeParse({ ...base, points: "120" }).success).toBe(false);
    expect(overrideTargetSchema.safeParse({ ...base, points: "10", note: "" }).success).toBe(false);
  });
});

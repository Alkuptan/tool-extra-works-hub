import { describe, expect, it } from "vitest";
import {
  overrideContractorSchema,
  progressUploadSchema,
  readDate,
  readPercent,
  tidyName,
} from "@/features/contractor-targets/schema";

describe("contractor progress template (docs/SPEC.md thing 18)", () => {
  it("reads progress as typed: 60%, 60 or 0.6", () => {
    expect(readPercent("60%")).toBe(0.6);
    expect(readPercent(60)).toBe(0.6);
    expect(readPercent(0.6)).toBe(0.6);
    expect(readPercent(1)).toBe(1);
    expect(readPercent("")).toBeNull();
    expect(readPercent(null)).toBeNull();
    expect(readPercent("n/a")).toBeNull();
  });
  it("one site engineer, one spelling", () => {
    expect(tidyName("Eng. hany  anwar")).toBe("Hany Anwar");
    expect(tidyName("  ")).toBeNull();
  });
  it("reads invoice dates from Excel serials and text", () => {
    expect(readDate(46356)).toBe("2026-11-30");
    expect(readDate("30/11/2026")).toBe("2026-11-30");
    expect(readDate("2026-11-30")).toBe("2026-11-30");
    expect(readDate("")).toBeNull();
  });
  it("refuses progress outside 0–100%", () => {
    const row = {
      agreement_id: "b6444444-0000-4000-8000-000000000001",
      poc: 1.2,
      invoice_no: null,
      invoice_date: null,
      site_engineer: null,
    };
    expect(progressUploadSchema.safeParse({ fileName: "x.xlsx", rows: [row] }).success).toBe(false);
    expect(
      progressUploadSchema.safeParse({ fileName: "x.xlsx", rows: [{ ...row, poc: 0.9 }] }).success,
    ).toBe(true);
  });
  it("a changed target is a percent between 0 and 100, or empty for the proposal", () => {
    const base = {
      month: "2026-12-01",
      agreementId: "b6444444-0000-4000-8000-000000000001",
      note: "ok",
    };
    expect(overrideContractorSchema.safeParse({ ...base, percent: "60" }).success).toBe(true);
    expect(overrideContractorSchema.safeParse({ ...base, percent: "" }).success).toBe(true);
    expect(overrideContractorSchema.safeParse({ ...base, percent: "120" }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  adminUpdateFieldSchema,
  bulkHandoverSchema,
  caseFiltersSchema,
  recordPocSchema,
} from "@/features/cases/schema";
import { importChunkSchema, previewImportSchema } from "@/features/imports/schema";
import { toRuleError } from "@/lib/rule-error";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";

const id = "33333333-0000-4000-8000-000000000001";

describe("recordPocSchema", () => {
  it("takes a percent between 0 and 100", () => {
    expect(recordPocSchema.safeParse({ caseId: id, percent: "62.5" }).success).toBe(true);
    expect(recordPocSchema.safeParse({ caseId: id, percent: 0 }).success).toBe(true);
    expect(recordPocSchema.safeParse({ caseId: id, percent: 100 }).success).toBe(true);
  });
  it("refuses a fraction-style mistake above 100, a negative and non-numbers", () => {
    expect(recordPocSchema.safeParse({ caseId: id, percent: 100.1 }).success).toBe(false);
    expect(recordPocSchema.safeParse({ caseId: id, percent: -1 }).success).toBe(false);
    expect(recordPocSchema.safeParse({ caseId: id, percent: "abc" }).success).toBe(false);
  });
});

describe("adminUpdateFieldSchema", () => {
  it("requires a note of at least three characters", () => {
    const base = { caseId: id, field: "amount_before_vat_egp", value: "1000" };
    expect(
      adminUpdateFieldSchema.safeParse({ ...base, note: "Corrected per finance" }).success,
    ).toBe(true);
    expect(adminUpdateFieldSchema.safeParse({ ...base, note: " " }).success).toBe(false);
    expect(adminUpdateFieldSchema.safeParse(base).success).toBe(false);
  });
  it("refuses a field that is not on the list", () => {
    const result = adminUpdateFieldSchema.safeParse({
      caseId: id,
      field: "invoice_id",
      value: "1",
      note: "why not",
    });
    expect(result.success).toBe(false);
  });
});

describe("bulkHandoverSchema", () => {
  it("requires a handover note", () => {
    expect(bulkHandoverSchema.safeParse({ fromPmId: id, toPmId: id, note: "" }).success).toBe(
      false,
    );
    expect(
      bulkHandoverSchema.safeParse({ fromPmId: id, toPmId: id, note: "Left on 30 Nov" }).success,
    ).toBe(true);
  });
});

describe("caseFiltersSchema", () => {
  it("accepts the known filters", () => {
    const result = caseFiltersSchema.safeParse({
      system: "RE",
      stream: "before_delivery",
      page: "3",
    });
    expect(result.success && result.data.page).toBe(3);
  });
  it("refuses an unknown finance system", () => {
    expect(caseFiltersSchema.safeParse({ system: "XX" }).success).toBe(false);
  });
});

describe("import schemas", () => {
  it("accepts numeric keys only", () => {
    const ok = {
      reportType: "invoice_detail",
      financeSystem: "GS",
      keys: [{ id: "10950", ref: "19757" }],
    };
    expect(previewImportSchema.safeParse(ok).success).toBe(true);
    expect(
      previewImportSchema.safeParse({ ...ok, keys: [{ id: "1; drop", ref: "1" }] }).success,
    ).toBe(false);
  });
  it("accepts flat rows of text and refuses odd column names", () => {
    const base = { batchId: id, reportType: "invoice_detail" };
    expect(
      importChunkSchema.safeParse({ ...base, rows: [{ invoice_id: "1", service: "Pool" }] })
        .success,
    ).toBe(true);
    expect(importChunkSchema.safeParse({ ...base, rows: [{ "Invoice ID": "1" }] }).success).toBe(
      false,
    );
    expect(importChunkSchema.safeParse({ ...base, rows: [] }).success).toBe(false);
  });
});

describe("toRuleError", () => {
  it("passes on the sentence a register rule wrote for the person", () => {
    const refused = toRuleError({
      code: "42501",
      message: "Progress cannot go down. Ask an admin to correct it.",
    });
    expect(refused).toBeInstanceOf(ForbiddenError);
    expect((refused as ForbiddenError).message).toContain("cannot go down");
    expect(toRuleError({ code: "23514", message: "A hold needs a reason." })).toBeInstanceOf(
      ValidationError,
    );
  });
  it("never passes on Postgres' own wording", () => {
    const rls = {
      code: "42501",
      message: 'new row violates row-level security policy for table "cases"',
    };
    expect(toRuleError(rls)).toBe(rls);
    const denied = { code: "42501", message: "permission denied for function seed_cases" };
    expect(toRuleError(denied)).toBe(denied);
  });
});

describe("format", () => {
  it("shows money without decimals, fractions as percents, and a dash for nothing", () => {
    expect(formatEgp(1234567.89)).toBe("1,234,568");
    expect(formatEgp(null)).toBe("—");
    expect(formatPercent(0.625, 1)).toBe("62.5%");
    expect(formatPercent(null)).toBe("—");
    expect(formatDate("2026-11-07")).toBe("07 Nov 2026");
    expect(formatDate(null)).toBe("—");
  });
});

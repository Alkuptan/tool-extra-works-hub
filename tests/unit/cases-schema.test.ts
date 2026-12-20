import { describe, expect, it } from "vitest";
import {
  CASE_COLUMNS,
  STANDARD_COLUMNS,
  columnsToKeep,
  parseColumns,
  placeEntry,
  splitForWork,
} from "@/features/cases/columns";
import { statusTone } from "@/features/cases/labels";
import {
  ADMIN_FIELDS,
  COLUMN_KEYS,
  adminUpdateFieldSchema,
  bulkSaveSchema,
  createCaseSchema,
  caseFiltersSchema,
  recordPocSchema,
  saveColumnsSchema,
  unassignCaseSchema,
} from "@/features/cases/schema";
import { importChunkSchema, previewImportSchema } from "@/features/imports/schema";
import { lowerPocSchema } from "@/features/requests/schema";
import { toRuleError } from "@/lib/rule-error";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";

const id = "33333333-0000-4000-8000-000000000001";

describe("lowerPocSchema", () => {
  it("a request to lower the progress needs a percent and a reason", () => {
    expect(
      lowerPocSchema.safeParse({ caseId: id, percent: "20", reason: "measured again" }).success,
    ).toBe(true);
    expect(lowerPocSchema.safeParse({ caseId: id, percent: "20", reason: "" }).success).toBe(false);
    expect(
      lowerPocSchema.safeParse({ caseId: id, percent: "120", reason: "measured again" }).success,
    ).toBe(false);
    expect(
      lowerPocSchema.safeParse({ caseId: id, percent: "-1", reason: "measured again" }).success,
    ).toBe(false);
  });
});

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
  it("takes the list's two marks, and only as yes / no", () => {
    // from the list: no screen is drawn again; again: a second try of the same save
    const marked = recordPocSchema.safeParse({
      caseId: id,
      percent: 40,
      fromList: true,
      again: true,
    });
    expect(marked.success && marked.data.fromList && marked.data.again).toBe(true);
    const plain = recordPocSchema.safeParse({ caseId: id, percent: 40 });
    expect(
      plain.success && plain.data.fromList === undefined && plain.data.again === undefined,
    ).toBe(true);
    expect(recordPocSchema.safeParse({ caseId: id, percent: 40, again: "yes" }).success).toBe(
      false,
    );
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

describe("caseFiltersSchema", () => {
  it("accepts the known filters", () => {
    const result = caseFiltersSchema.safeParse({
      stream: "before_delivery",
      page: "3",
    });
    expect(result.success && result.data.page).toBe(3);
  });
  it("refuses an unknown stream", () => {
    expect(caseFiltersSchema.safeParse({ stream: "XX" }).success).toBe(false);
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

describe("All cases columns", () => {
  it("the standard view is the owner's eleven columns and the latest note, in order", () => {
    expect(STANDARD_COLUMNS).toEqual([
      "unit",
      "stream",
      "quotation",
      "paid_on",
      "amount",
      "scope",
      "status",
      "pm",
      "contractor",
      "progress",
      "max_contractual",
      "note",
    ]);
  });
  it("nothing saved, or nothing usable, gives the standard view", () => {
    expect(parseColumns(undefined)).toEqual(STANDARD_COLUMNS);
    expect(parseColumns("")).toEqual(STANDARD_COLUMNS);
    expect(parseColumns("margin.dry_cost")).toEqual(STANDARD_COLUMNS);
  });
  it("a saved view keeps its order and drops unknown names and repeats", () => {
    expect(parseColumns("pm.unit.margin.pm.client")).toEqual(["pm", "unit", "client"]);
  });
  it("the progress box is a column only for those who record progress", () => {
    // nobody's saved view changes: the box stays last until it is moved
    expect(placeEntry(STANDARD_COLUMNS, true)).toEqual([...STANDARD_COLUMNS, "entry"]);
    expect(placeEntry(["pm", "unit"], true)).toEqual(["pm", "unit", "entry"]);
    expect(placeEntry(["pm", "entry", "unit"], true)).toEqual(["pm", "entry", "unit"]);
    // never first: the first column opens the case
    expect(placeEntry(["entry", "pm", "unit"], true)).toEqual(["pm", "entry", "unit"]);
    expect(placeEntry(["entry"], true)).toEqual([...STANDARD_COLUMNS, "entry"]);
    // a viewer has no box, wherever a cookie puts it
    expect(placeEntry(["pm", "entry", "unit"], false)).toEqual(["pm", "unit"]);
    expect(placeEntry(["entry"], false)).toEqual(STANDARD_COLUMNS);
    // the last place is not kept as a choice
    expect(columnsToKeep([...STANDARD_COLUMNS, "entry"])).toEqual(STANDARD_COLUMNS);
    expect(columnsToKeep(["pm", "entry", "unit"])).toEqual(["pm", "entry", "unit"]);
    // a PM's month figures come before a box in the last place, after one moved
    expect(splitForWork(["pm", "unit", "entry"])).toEqual({
      before: ["pm", "unit"],
      after: ["entry"],
    });
    expect(splitForWork(["pm", "entry", "unit"]).after).toEqual([]);
  });
  it("the columns that can be saved are exactly the ones the list can show", () => {
    expect([...COLUMN_KEYS]).toEqual(CASE_COLUMNS.map((c) => c.key));
  });
  it("saving needs at least one column, each once, all known", () => {
    expect(saveColumnsSchema.safeParse({ columns: ["unit", "pm"] }).success).toBe(true);
    expect(saveColumnsSchema.safeParse({ columns: [] }).success).toBe(false);
    expect(saveColumnsSchema.safeParse({ columns: ["unit", "unit"] }).success).toBe(false);
    expect(saveColumnsSchema.safeParse({ columns: ["margin"] }).success).toBe(false);
  });
});

describe("All cases filters", () => {
  it("offer no finance system, category, record class or Fees status", () => {
    const f = caseFiltersSchema.parse({ system: "GS", category: "fees", klass: "historic" });
    expect(f).not.toHaveProperty("system");
    expect(f).not.toHaveProperty("category");
    expect(f).not.toHaveProperty("klass");
    expect(caseFiltersSchema.safeParse({ status: "fees" }).success).toBe(false);
    expect(caseFiltersSchema.safeParse({ status: "in_progress" }).success).toBe(true);
  });
  it("sort by the invoice paid date", () => {
    expect(caseFiltersSchema.safeParse({ sort: "invoice_paid_on" }).success).toBe(true);
  });

  it("every column of the list has a sort the filters accept", async () => {
    const { CASE_COLUMNS } = await import("@/features/cases/columns");
    for (const column of CASE_COLUMNS) {
      expect(column.sort, column.key).toBeTruthy();
      expect(caseFiltersSchema.safeParse({ sort: column.sort }).success, column.key).toBe(true);
    }
    expect(caseFiltersSchema.safeParse({ sort: "id; drop table" }).success).toBe(false);
  });
});

describe("a case added by hand", () => {
  const ok = {
    financeSystem: "GS",
    invoiceId: "",
    unitCode: "CY-1",
    category: "works",
    stream: "after_delivery",
    amountBeforeVat: "250000",
    contractualDurationDays: "90",
    durationDays: "",
    note: "Paid outside iGouna",
  };
  it("needs a unit, an amount, a stream for works, and a note", () => {
    expect(createCaseSchema.safeParse(ok).success).toBe(true);
    expect(createCaseSchema.safeParse({ ...ok, unitCode: " " }).success).toBe(false);
    expect(createCaseSchema.safeParse({ ...ok, amountBeforeVat: "abc" }).success).toBe(false);
    expect(createCaseSchema.safeParse({ ...ok, stream: "" }).success).toBe(false);
    expect(createCaseSchema.safeParse({ ...ok, note: "" }).success).toBe(false);
  });
  it("lets fees go without a stream, and refuses zero days or a bad email", () => {
    expect(createCaseSchema.safeParse({ ...ok, category: "fees", stream: "" }).success).toBe(true);
    expect(createCaseSchema.safeParse({ ...ok, contractualDurationDays: "0" }).success).toBe(false);
    expect(createCaseSchema.safeParse({ ...ok, clientEmail: "not-an-email" }).success).toBe(false);
  });
  it("keeps typed invoice numbers below the placeholder range", () => {
    expect(createCaseSchema.safeParse({ ...ok, invoiceId: "12345" }).success).toBe(true);
    expect(createCaseSchema.safeParse({ ...ok, invoiceId: "900000001" }).success).toBe(false);
  });
});

describe("status colours", () => {
  it("a finished or stopped case takes its own colour", () => {
    expect(statusTone("completed", "behind").tone).toContain("bg-green-600");
    expect(statusTone("hold", null).tone).toContain("bg-black");
    expect(statusTone("cancelled", null).tone).toContain("bg-black");
  });
  it("a running case takes its schedule's colour and names it", () => {
    expect(statusTone("in_progress", "ahead")).toEqual({
      tone: expect.stringContaining("bg-blue-600 text-white"),
      label: "In progress · Ahead",
    });
    expect(statusTone("in_progress", "on_schedule").tone).toContain("bg-cyan-400");
    expect(statusTone("in_progress", "behind").tone).toContain("bg-orange-500");
    expect(statusTone("not_started", "delayed").tone).toContain("bg-red-600");
    expect(statusTone("in_progress", null)).toEqual({ tone: null, label: "In progress" });
  });
  it("admins can change both durations", () => {
    expect(Object.keys(ADMIN_FIELDS)).toEqual(
      expect.arrayContaining(["contractual_duration_days", "duration_days"]),
    );
  });
});

describe("unassigning", () => {
  it("needs a note; the bulk sheet takes an empty PM as unassign", () => {
    const caseId = "33333333-0000-4000-8000-000000000001";
    expect(unassignCaseSchema.safeParse({ caseId, note: "Back to the pool" }).success).toBe(true);
    expect(unassignCaseSchema.safeParse({ caseId, note: "" }).success).toBe(false);
    expect(
      bulkSaveSchema.safeParse({
        changes: [],
        newCases: [],
        assignments: [{ caseId, pmId: "" }],
        note: "Reshuffle",
      }).success,
    ).toBe(true);
  });
  it("All cases can be filtered to the cases nobody holds", () => {
    expect(caseFiltersSchema.safeParse({ pm: "none" }).success).toBe(true);
    expect(caseFiltersSchema.safeParse({ pm: "someone" }).success).toBe(false);
  });
});

describe("legacy", () => {
  it("the list filter takes hide or only, and drops anything else", async () => {
    const { caseFiltersSchema, setLegacySchema } = await import("@/features/cases/schema");
    expect(caseFiltersSchema.parse({ legacy: "only" }).legacy).toBe("only");
    expect(caseFiltersSchema.safeParse({ legacy: "yes" }).success).toBe(false);
    const caseId = "0b8f5a52-6f5e-4c0e-9f43-1f2d6f1f0a11";
    expect(setLegacySchema.safeParse({ caseId, legacy: true, note: "old case" }).success).toBe(
      true,
    );
    expect(setLegacySchema.safeParse({ caseId, legacy: true, note: " " }).success).toBe(false);
  });
  it("the rule takes two dates, the second not later than the first, and a note", async () => {
    const { legacyRuleSchema } = await import("@/features/cases/schema");
    const ok = { finishedBefore: "2027-01-01", paidBefore: "2026-01-01", note: "end of 2026" };
    expect(legacyRuleSchema.safeParse(ok).success).toBe(true);
    expect(legacyRuleSchema.safeParse({ ...ok, paidBefore: "2027-06-01" }).success).toBe(false);
    expect(legacyRuleSchema.safeParse({ ...ok, finishedBefore: "1-1-2027" }).success).toBe(false);
    expect(legacyRuleSchema.safeParse({ ...ok, note: "" }).success).toBe(false);
  });
});

describe("sequence of works", () => {
  it("takes a case to follow, one of the four kinds, a gap in whole days and a note", async () => {
    const { setCaseLinkSchema, CASE_LINK_RELATIONS } = await import("@/features/cases/schema");
    const ok = {
      caseId: "0b8f5a52-6f5e-4c0e-9f43-1f2d6f1f0a11",
      predecessorId: "0b8f5a52-6f5e-4c0e-9f43-1f2d6f1f0a12",
      relation: "FS",
      lagDays: 0,
      note: "tiling after the pool",
    };
    expect(CASE_LINK_RELATIONS).toEqual(["FS", "SS", "FF", "SF"]);
    for (const relation of CASE_LINK_RELATIONS) {
      expect(setCaseLinkSchema.safeParse({ ...ok, relation }).success).toBe(true);
    }
    expect(setCaseLinkSchema.safeParse({ ...ok, lagDays: -14 }).success).toBe(true);
    expect(setCaseLinkSchema.safeParse({ ...ok, relation: "XX" }).success).toBe(false);
    expect(setCaseLinkSchema.safeParse({ ...ok, lagDays: 1.5 }).success).toBe(false);
    expect(setCaseLinkSchema.safeParse({ ...ok, lagDays: 900 }).success).toBe(false);
    expect(setCaseLinkSchema.safeParse({ ...ok, predecessorId: "" }).success).toBe(false);
    expect(setCaseLinkSchema.safeParse({ ...ok, note: " " }).success).toBe(false);
  });

  it("a project filter is a zone's name or none, never a pattern", () => {
    expect(caseFiltersSchema.safeParse({ zone: "Ancient Hill" }).success).toBe(true);
    expect(caseFiltersSchema.safeParse({ zone: "none" }).success).toBe(true);
    expect(caseFiltersSchema.safeParse({ zone: "Anc%" }).success).toBe(false);
    expect(caseFiltersSchema.safeParse({ zone: "A*" }).success).toBe(false);
    expect(caseFiltersSchema.safeParse({ zone: "A_c" }).success).toBe(false);
  });

  it("a sort takes three directions: up, down, and the empty ones first", () => {
    for (const dir of ["asc", "desc", "blank"]) {
      expect(caseFiltersSchema.safeParse({ sort: "contractor", dir }).success).toBe(true);
    }
    expect(caseFiltersSchema.safeParse({ sort: "contractor", dir: "empty" }).success).toBe(false);
  });

  it("the next rows of the list: the list's filters, a start and a size within the list's limit", async () => {
    const { moreCasesSchema, LIST_MOST } = await import("@/features/cases/schema");
    const ok = { sched: "late", sort: "delayed_days", dir: "desc", offset: 25, size: 50 };
    expect(moreCasesSchema.safeParse(ok).success).toBe(true);
    expect(moreCasesSchema.safeParse({ offset: 25, size: 50 }).success).toBe(true);
    // the page's own first rows are never asked for again, and the list stops
    expect(moreCasesSchema.safeParse({ ...ok, offset: 0 }).success).toBe(false);
    expect(moreCasesSchema.safeParse({ ...ok, offset: LIST_MOST + 1 }).success).toBe(false);
    expect(moreCasesSchema.safeParse({ ...ok, size: 0 }).success).toBe(false);
    expect(moreCasesSchema.safeParse({ ...ok, size: LIST_MOST + 1 }).success).toBe(false);
    expect(moreCasesSchema.safeParse({ ...ok, sched: "nonsense" }).success).toBe(false);
    expect(moreCasesSchema.safeParse({ ...ok, size: undefined }).success).toBe(false);
  });

  it("a pasted list of quotations and days is read line by line, nothing guessed", async () => {
    const { readDurationList, durationListSchema } = await import("@/features/cases/schema");
    // two columns from Excel under a heading, a comma, and a line with no days
    const read = readDurationList("Quotation\tDays\n125034\t90\n125078, 120\n125101\n\n", 60);
    expect(read.problems).toEqual([]);
    expect(read.lines).toEqual([
      { quotationId: 125034, days: 90 },
      { quotationId: 125078, days: 120 },
      { quotationId: 125101, days: 60 },
    ]);
    // no days for all: the bare line is a problem, the others are read
    const bare = readDurationList("125034 90\n125101", null);
    expect(bare.lines).toEqual([{ quotationId: 125034, days: 90 }]);
    expect(bare.problems).toEqual(["125101: no days on its line and no days for all"]);
    // not a number, days out of range, the same quotation with two answers
    const bad = readDurationList("125034 90\nabc 12\n125078 0\n125079 ninety\n125034 45", null);
    expect(bad.lines).toEqual([{ quotationId: 125034, days: 90 }]);
    expect(bad.problems).toHaveLength(4);
    // the same line twice is not a problem
    expect(readDurationList("5 10\n5 10", null)).toEqual({
      lines: [{ quotationId: 5, days: 10 }],
      problems: [],
    });
    const ok = {
      lines: [{ quotationId: 125034, days: 90 }],
      note: "From the contracts",
      apply: true,
    };
    expect(durationListSchema.safeParse(ok).success).toBe(true);
    expect(durationListSchema.safeParse({ ...ok, lines: [] }).success).toBe(false);
    expect(
      durationListSchema.safeParse({ ...ok, lines: [{ quotationId: 1, days: 4000 }] }).success,
    ).toBe(false);
    expect(
      durationListSchema.safeParse({ ...ok, lines: [{ quotationId: 1, days: 1.5 }] }).success,
    ).toBe(false);
  });
});

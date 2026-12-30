import { describe, expect, it } from "vitest";
import { readInvoiceFile, type FileLine, type Tab } from "@/features/contractor-invoices/parse";
import {
  keysToAsk,
  reviewRows,
  approveAtPm,
  approvedOfKept,
  filesToKeep,
  sameLineTwice,
  approvedFigures,
  summarize,
  whatIfTotals,
  type InvoiceFile,
  type ToolLine,
} from "@/features/contractor-invoices/match";
import { invoiceLinesSchema, saveReviewSchema } from "@/features/contractor-invoices/schema";
import { reviewWorkbook } from "@/features/contractor-invoices/sheet";

const golfTab = (name: string, hidden = false): Tab => ({
  name,
  hidden,
  rows: [
    [null, "شركة البحر الأحمر للمقاولات والتشييد"],
    [null, "مشروع فيلات الجولف والتبة"],
    [],
    [null, "بيان المقايسات المعدة بمعرفة شركة الجونة للخدمات"],
    [],
    [
      null,
      "رقم مسلسل المقايسة",
      "رقم الفيلا",
      "كود المشروع",
      "القيمة المالية",
      null,
      "نوع الأعمال",
      "نسبة الإنجاز فى  31/7/2025",
      "نسبة الإنجاز فى  31/10/2026",
      "نسبة الإنجاز الحالية",
      "نسبة الإنجاز فى  30/11/2026",
      "قيمة المستخلص",
    ],
    [null, null, null, null, "القيمة", "العملة"],
    [],
    [null, 59, "16", "GV", 1000, "L.E.", "كهرباء", 1, 1, 0, 1, 0],
    [null, "OD 805", "AS 186", "AS", 2000, "L.E.", "تعديلات", 0, 0.25, 0.5, 0.75, 1000],
    [null, 2848, "AH 90", "AH", 500, "L.E.", "لاند سكيب", 0, 0, 0, 0, 0],
    [null, null, "الإجمالى", null, 3500],
  ],
});

describe("reading the contractors invoice files", () => {
  it("reads the Golf statement by its headings and leaves other tabs out", () => {
    const file = readInvoiceFile("golf.xlsx", [
      golfTab("بمعرفة شركة الجونة للخدمات 14%"),
      golfTab("last month", true),
      {
        name: "FD23",
        hidden: false,
        rows: [
          [null, "Contract No."],
          [null, "M", "Description"],
        ],
      },
    ]);
    expect(file.contractor).toBe("golf");
    expect(file.system).toBe("GS");
    expect(file.tabs).toEqual([
      { name: "بمعرفة شركة الجونة للخدمات 14%", layout: "golf", lines: 3, periodEnd: "2026-11-30" },
    ]);
    expect(file.skipped.map((tab) => tab.why)).toEqual([
      "a hidden tab",
      "not a statement of quotations",
    ]);
    expect(file.lines[1]).toMatchObject({
      serial: "805",
      unit: "AS 186",
      value: 2000,
      before: 0.25,
      month: 0.5,
      total: 0.75,
      claim: 1000,
    });
  });

  it("reads the Marina statement for Gouna Services: this month = current minus previous", () => {
    const file = readInvoiceFile("marina-gs.xlsx", [
      {
        name: "نسبة الانجاز",
        hidden: false,
        rows: [
          ["شركة البحر الأحمر للمقاولات والتشييد"],
          ["مشروع المارينا الجديدة"],
          ["مستخلص الجونة للخدمات رقم ( 132)"],
          [
            "رقم المقايسة",
            "اســــــم العميــــل",
            "مكان المقايسة",
            "عملة المقايسة",
            "قيمة  المقايسة",
            null,
            null,
            null,
            "نسبة الانجاز السابقة %",
            "نسبة الانجاز الحالية %",
            "قيمة نسبة الانجاز عن الفترة",
          ],
          [null, null, null, null, "قيمة المقايسه الأصليه"],
          [751, "A client", "FSFV-05", null, 4000, 4560, null, 4560, 0.6, 0.9, 1368],
          ["الإجمالى", null, null, null, 4000],
        ],
      },
    ]);
    expect(file.contractor).toBe("marina");
    expect(file.system).toBe("GS");
    expect(file.lines).toHaveLength(1);
    expect(file.lines[0]).toMatchObject({
      serial: "751",
      unit: "FSFV-05",
      value: 4000,
      claim: 1368,
    });
    expect(file.lines[0].month).toBeCloseTo(0.3);
  });

  it("takes a quotation's value with its tax where the statement has that column", () => {
    // the invoice is worked out on the value after tax: the review must add up to the file's total
    const gs = readInvoiceFile("marina-gs.xlsx", [
      {
        name: "نسبة الانجاز",
        hidden: false,
        rows: [
          ["مستخلص الجونة للخدمات رقم ( 133)"],
          [
            "رقم المقايسة",
            null,
            "مكان المقايسة",
            null,
            "قيمة  المقايسة",
            null,
            null,
            null,
            "نسبة الانجاز السابقة %",
            "نسبة الانجاز الحالية %",
            "قيمة نسبة الانجاز عن الفترة",
          ],
          [null, null, null, null, "قيمة المقايسه الأصليه", "قيمة المقايسه بعد زيادة الضرائب"],
          [751, "A client", "FSFV-05", null, 4000, 4560, null, 4560, 0.6, 0.9, 1368],
        ],
      },
    ]);
    expect(gs.lines[0]).toMatchObject({ serial: "751", value: 4560, claim: 1368 });

    const od = readInvoiceFile("marina-od.xlsx", [
      {
        name: "Quotations",
        hidden: false,
        rows: [
          [null, null, "إلي القطاع العقاري بشركة أوراسكوم"],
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
            "بيان التعاقد",
          ],
          [
            null,
            null,
            null,
            null,
            "الاجمالى",
            "الحالى",
            "السابق",
            null,
            null,
            null,
            "قيمة المقايسه بعد زيادة الضرائب",
            "قيمة المقايسه الأصليه",
          ],
          [
            null,
            null,
            null,
            1026,
            0.9,
            0.1,
            0.8,
            null,
            null,
            null,
            1140,
            1000,
            null,
            "NB-028",
            "OD (226)",
          ],
        ],
      },
    ]);
    expect(od.lines[0]).toMatchObject({ serial: "226", unit: "NB-028", value: 1140 });
  });

  it("reads the Marina statement for OD Real Estate by its OD (n) serials", () => {
    const file = readInvoiceFile("marina-od.xlsx", [
      {
        name: "Quotations",
        hidden: false,
        rows: [
          [null, null, "مستخلص رقم ( 122 )"],
          [null, null, "إلي القطاع العقاري بشركة أوراسكوم"],
          [
            null,
            null,
            "ملاحظات",
            "قيمة ما تم إنجازه",
            "كميات",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            "الوحده",
            "بيان التعاقد",
            null,
            "م",
          ],
          [
            null,
            null,
            null,
            null,
            "الاجمالى",
            "الحالى",
            "السابق",
            null,
            null,
            null,
            null,
            "قيمة المقايسه الأصليه",
          ],
          [
            null,
            null,
            null,
            900,
            0.9,
            0.1,
            0.8,
            null,
            null,
            null,
            null,
            1000,
            null,
            "FSFV-27",
            "OD (275)",
            1,
          ],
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
            1000,
            null,
            "a heading row",
          ],
        ],
      },
    ]);
    expect(file.contractor).toBe("marina");
    expect(file.system).toBe("OD");
    expect(file.lines).toEqual([
      {
        tab: "Quotations",
        serial: "275",
        unit: "FSFV-27",
        works: "",
        value: 1000,
        before: 0.8,
        month: 0.1,
        total: 0.9,
        claim: null,
      },
    ]);
  });
});

const line = (serial: string, before: number, month: number, value = 50) => ({
  tab: "t",
  serial,
  unit: "U-1",
  works: "",
  value,
  before,
  month,
  total: before + month,
  claim: null,
});
const tool = (
  serial: string,
  contractor: string,
  agreementId: number,
  rest: Partial<{
    agreement: number;
    invoice: number;
    dry: number | null;
    start: number;
    end: number;
    status: string;
  }> = {},
): ToolLine => [
  "GS",
  serial,
  contractor,
  agreementId,
  7000,
  "GS-1",
  "case-1",
  "U-1",
  "after_delivery",
  rest.status ?? "in_progress",
  "works",
  rest.agreement ?? 50,
  rest.invoice ?? 200,
  rest.dry === undefined ? 100 : rest.dry,
  "record",
  rest.start ?? 0.25,
  rest.end ?? 0.5,
  0.6,
  "A PM",
];

describe("the review of an invoice against the tool", () => {
  const files: InvoiceFile[] = [
    {
      name: "golf.xlsx",
      contractor: "golf",
      system: "GS",
      lines: [
        line("1", 0.25, 0.5),
        line("2", 1, 0),
        line("3", 0.2, 0.1),
        line("4", 0, 0),
        line("5", 0, 0.4),
      ],
    },
  ];

  it("asks only for the lines that moved or are still open", () => {
    expect(keysToAsk(files)).toEqual([
      ["GS", "1"],
      ["GS", "3"],
      ["GS", "4"],
      ["GS", "5"],
    ]);
  });

  it("works the revenue out on the PM progress: invoice 200, dry cost 100, agreement 50, 25% = 25", () => {
    const rows = reviewRows(files, [
      tool("1", "Red Sea Company- El Golf Project", 11),
      tool("1", "Another Contractor", 12, { agreement: 999 }),
      tool("3", "Red Sea Company- Marina", 13),
      tool("4", "Red Sea Company- El Golf Project", 14, { status: "completed" }),
      tool("5", "Red Sea Company- El Golf Project", 15, { dry: null }),
    ]);
    const first = rows.find((row) => row.serial === "1")!;
    expect(first).toMatchObject({
      found: true,
      agreementId: 11,
      share: 0.5,
      pmMonth: 0.25,
      revenueMonth: 25,
      revenueToDate: 50,
      claimedMonth: 50,
      check: "contractor_ahead",
      note: "",
    });
    // the finished line is not listed; the serial held by another contractor is not found
    expect(rows.map((row) => row.serial)).toEqual(["1", "3", "5"]);
    expect(rows[1]).toMatchObject({
      found: false,
      note: "the tool holds this serial for another contractor only",
    });
    expect(rows[2]).toMatchObject({
      found: true,
      revenueMonth: null,
      note: "no dry cost: revenue not worked out",
    });

    const summary = summarize(files, rows);
    expect(summary[0]).toMatchObject({
      read: 5,
      listed: 2,
      notFound: 1,
      moved: 2,
      revenueMonth: 25,
      contractorAhead: 1,
    });
    expect(summary.at(-1)).toMatchObject({ file: "Total", revenueMonth: 25 });

    const book = reviewWorkbook("November 2026", summary, rows);
    expect(book.map((sheet) => sheet.name)).toEqual(["Summary", "golf", "Not found in the tool"]);
    expect(book[1].grid[0]).toHaveLength(book[1].widths.length);
    expect(book[1].grid[1][29]).toBe(25);
    // the invoice worked out: the value in the file 50 x the 50% of the month
    expect(first).toMatchObject({ invoiceValue: 25, difference: 0.25, differenceEgp: 12.5 });
    expect(summary[0]).toMatchObject({ invoiceValue: 45, aheadEgp: 12.5 });
  });

  it("a serial held by two agreements gives a row per agreement, the nearest value first", () => {
    const one = [{ ...files[0], lines: [{ ...line("1", 0, 0.5, 100), claim: 57 }] }];
    const rows = reviewRows(one, [
      tool("1", "Red Sea Company- El Golf Project", 21, { agreement: 9000, dry: 18000 }),
      tool("1", "Red Sea Company- El Golf Project", 22, { agreement: 114, dry: 228 }),
    ]);
    expect(rows.map((row) => row.agreementId)).toEqual([22, 21]);
    expect(rows[0]).toMatchObject({
      extra: false,
      invoiceValue: 50,
      claim: 57,
      claimRatio: 1.14,
      note: "agreement 1 of 2 with this serial in the tool",
    });
    // the file has one line: its own figures are not repeated
    expect(rows[1]).toMatchObject({
      extra: true,
      invoiceValue: null,
      claim: null,
      revenueMonth: 25,
    });
    expect(summarize(one, rows)[0]).toMatchObject({
      listed: 1,
      moved: 1,
      invoiceValue: 50,
      claimed: 57,
    });
  });

  it("notes a value that is not the agreement and a month that is not total minus before", () => {
    const odd = { ...line("1", 0.2, 0.1, 80), total: 0.5 };
    const rows = reviewRows([{ ...files[0], lines: [odd] }], [tool("1", "Red Sea Golf", 41)]);
    expect(rows[0].note).toBe(
      "this month is not the total minus before in the file; the value in the file is not the agreement in the tool",
    );
    expect(rows[0].invoiceValue).toBe(24);
  });

  it("what-if: an approved total changes the invoice value and the revenue of the line", () => {
    const one = [{ ...files[0], lines: [line("1", 0.25, 0.5)] }];
    const rows = reviewRows(one, [tool("1", "Red Sea Golf", 51)]);
    // as claimed: 50 x 50% = 25 invoiced, 100 x 50% = 50 revenue
    expect(whatIfTotals(rows, {})).toMatchObject({
      changed: 0,
      invoiceClaimed: 25,
      invoiceApproved: 25,
      revenueApproved: 50,
    });
    // approved at 60% in place of 75%: 35% this month
    expect(approvedFigures(rows[0], { [rows[0].line]: 0.6 })).toMatchObject({
      invoiceValue: 17.5,
      revenue: 35,
    });
    // brought down to the PM's 50%: 25% this month = the revenue on the PM progress
    const atPm = approveAtPm(rows);
    expect(atPm).toEqual({ [rows[0].line]: 0.5 });
    expect(whatIfTotals(rows, atPm)).toMatchObject({
      changed: 1,
      invoiceApproved: 12.5,
      revenueApproved: 25,
      revenuePm: 25,
    });
    // the download carries the approved figure and formulas that follow it
    const sheet = reviewWorkbook("November 2026", summarize(one, rows), rows, atPm)[1].grid;
    expect(sheet[0][33]).toBe("APPROVED TOTAL (change this)");
    expect(sheet[1].slice(33, 37)).toEqual([
      0.5,
      { t: "n", f: "AH2-P2" },
      { t: "n", f: "K2*AI2" },
      { t: "n", f: "M2*O2*AI2" },
    ]);
    expect(sheet[2][36]).toEqual({ t: "n", f: "SUBTOTAL(9,AK2:AK2)" });
  });

  it("marks PM ahead and same", () => {
    const rows = reviewRows(
      [{ ...files[0], lines: [line("1", 0.1, 0.1), line("3", 0.3, 0.2)] }],
      [tool("1", "Red Sea Golf", 31), tool("3", "Red Sea Golf", 32)],
    );
    expect(rows.map((row) => row.check)).toEqual(["pm_ahead", "same"]);
  });
});

describe("what the review may ask", () => {
  it("takes a month and GS / OD serials only", () => {
    expect(
      invoiceLinesSchema.safeParse({ month: "2026-11-01", keys: [["GS", "12"]] }).success,
    ).toBe(true);
    expect(
      invoiceLinesSchema.safeParse({ month: "2026-11-01", keys: [["RE", "12"]] }).success,
    ).toBe(false);
    expect(invoiceLinesSchema.safeParse({ month: "2026-11", keys: [["GS", "12"]] }).success).toBe(
      false,
    );
    expect(invoiceLinesSchema.safeParse({ month: "2026-11-01", keys: [] }).success).toBe(false);
  });
});

describe("keeping a month's approved invoice (plan 079)", () => {
  const line = (serial: string, before: number, total: number): FileLine => ({
    tab: "T",
    serial,
    unit: "U-1",
    works: "works",
    value: 1000,
    before,
    month: total - before,
    total,
    claim: null,
  });
  const files: InvoiceFile[] = [
    {
      name: "golf.xlsx",
      contractor: "golf",
      system: "GS",
      // the middle line is finished and did not move: it is not kept
      lines: [line("1", 0.2, 0.5), line("2", 1, 1), line("3", 0, 0.4)],
    },
  ];

  it("keeps the lines worth listing with the total approved, and opens them the same", () => {
    const rows = reviewRows(files, []);
    const kept = filesToKeep(files, rows, { "0-0": 0.3, "0-2": 0.4 });
    expect(kept[0].linesRead).toBe(3);
    expect(kept[0].lines.map((l) => [l.serial, l.approved])).toEqual([
      ["1", 0.3],
      // the same as the contractor's own total: nothing was changed
      ["3", null],
    ]);
    expect(saveReviewSchema.safeParse({ month: "2026-11-01", files: kept }).success).toBe(true);

    // opened again the kept lines are the whole file, so the keys follow their new places
    const opened: InvoiceFile[] = [{ ...files[0], lines: kept[0].lines, linesRead: 3 }];
    expect(approvedOfKept(kept)).toEqual({ "0-0": 0.3 });
    expect(reviewRows(opened, []).map((row) => row.line)).toEqual(["0-0", "0-1"]);
    expect(summarize(opened, reviewRows(opened, []))[0].read).toBe(3);
    // kept again unchanged, it is the same
    expect(filesToKeep(opened, reviewRows(opened, []), approvedOfKept(kept))[0].lines).toEqual(
      kept[0].lines,
    );
  });

  it("keeps two files of the same contractor and system as one invoice", () => {
    const second = {
      ...files[0],
      name: "golf more.xlsx",
      lines: [line("7", 0.1, 0.6), line("8", 1, 1)],
    };
    const two = [files[0], second];
    expect(sameLineTwice(two)).toBeNull();
    const rows = reviewRows(two, []);
    const kept = filesToKeep(two, rows, { "1-0": 0.5 });
    expect(kept).toHaveLength(1);
    expect(kept[0].name).toBe("golf.xlsx + golf more.xlsx");
    expect(kept[0].linesRead).toBe(5);
    expect(kept[0].lines.map((l) => [l.serial, l.approved])).toEqual([
      ["1", null],
      ["3", null],
      ["7", 0.5],
    ]);
    const alone = filesToKeep([second], reviewRows([second], []), { "0-0": 0.5 })[0];
    const first = filesToKeep([files[0]], reviewRows([files[0]], []), {})[0];
    expect(kept[0].invoiceApproved).toBeCloseTo(first.invoiceApproved + alone.invoiceApproved, 6);
    expect(saveReviewSchema.safeParse({ month: "2026-11-01", files: kept }).success).toBe(true);
    // opened again as one file, the approved total is found at its new place
    expect(approvedOfKept(kept)).toEqual({ "0-2": 0.5 });
  });

  it("refuses a line that is in two files of the same contractor and system", () => {
    const two = [files[0], { ...files[0], name: "golf again.xlsx" }];
    expect(sameLineTwice(two)).toBe("1 is in golf.xlsx and in golf again.xlsx");
    expect(sameLineTwice([files[0], { ...files[0], system: "OD" }])).toBeNull();
  });
});

/**
 * The workbook of the Contractor invoices review (plan 075): a summary, a tab
 * per invoice file, and the lines the tool does not hold. Pure: the browser
 * writes the file from these grids.
 */
import {
  CHECK_LABELS,
  approvedTotal,
  type Approved,
  type FileSummary,
  type ReviewRow,
} from "./match";

/** A value, or a formula Excel works out again when a figure it reads is changed. */
type Cell = string | number | null | { t: "n"; f: string };

export type SheetGrid = {
  name: string;
  grid: Cell[][];
  widths: number[];
  /** Columns (from 0) written as percentages / as whole amounts, from row `from`. */
  percent: number[];
  money: number[];
  from: number;
};

const STREAMS: Record<string, string> = {
  after_delivery: "After Delivery",
  before_delivery: "Before Delivery",
};
const status = (value: string | null) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ") : null;
const serial = (value: string): Cell => (/^\d+$/.test(value) ? Number(value) : value);
const round4 = (value: number | null) =>
  value === null ? null : Math.round(value * 10000) / 10000;

export const REVIEW_HEADINGS = [
  "Serial",
  "System",
  "Unit (invoice)",
  "Unit (tool)",
  "Case",
  "Quotation",
  "Stream",
  "Case status",
  "PM",
  "Agreement ID",
  "Value in the file",
  "Agreement (EGP)",
  "Case invoice before VAT (EGP)",
  "Dry cost (EGP)",
  "Share = agreement / dry cost",
  "Contractor: before",
  "Contractor: this month",
  "Contractor: total",
  "Invoice value worked out (file value x this month)",
  "Claimed in the file",
  "Claimed / worked out",
  "PM: start of month",
  "PM: end of month",
  "PM: this month",
  "PM: now",
  "Contractor minus PM (month end)",
  "Contractor minus PM (now)",
  "Difference in agreement money (month end)",
  "Check",
  "Revenue of the month (PM progress)",
  "Revenue to the month end (PM progress)",
  "Revenue of the month (contractor progress)",
  "Difference of the month",
  "APPROVED TOTAL (change this)",
  "Approved this month",
  "Approved invoice value",
  "Revenue of the month (approved progress)",
  "Note",
];

/** The column the admin changes in the workbook, from 0. */
export const APPROVED_COLUMN = 33;

/** The lines of a file: the ones that moved first, then by serial. */
export function fileGrid(rows: ReviewRow[], approved: Approved = {}): Cell[][] {
  const ordered = [...rows].sort(
    (a, b) =>
      Number(b.moved) - Number(a.moved) ||
      (Number(a.serial) || 0) - (Number(b.serial) || 0) ||
      (a.serial < b.serial ? -1 : a.serial > b.serial ? 1 : 0),
  );
  // P = contractor before, K = value in the file, M = case invoice, O = share, AH = approved
  const sum = (column: string): Cell =>
    ordered.length > 0
      ? { t: "n", f: `SUBTOTAL(9,${column}2:${column}${ordered.length + 1})` }
      : null;
  const total: Cell[] = REVIEW_HEADINGS.map(() => null);
  total[0] = "Total";
  for (const [index, column] of [
    [18, "S"],
    [19, "T"],
    [29, "AD"],
    [31, "AF"],
    [35, "AJ"],
    [36, "AK"],
  ] as const) {
    total[index] = sum(column);
  }
  return [
    REVIEW_HEADINGS,
    ...ordered.map((r, index): Cell[] => [
      serial(r.serial),
      r.system,
      r.unitFile,
      r.unit,
      r.caseRef,
      r.quotation,
      r.stream ? (STREAMS[r.stream] ?? r.stream) : null,
      status(r.status),
      r.pm,
      r.agreementId,
      r.valueFile,
      r.agreementEgp,
      r.invoiceEgp,
      r.dryEgp,
      round4(r.share),
      round4(r.before),
      round4(r.month),
      round4(r.total),
      r.invoiceValue,
      r.claim,
      r.claimRatio,
      round4(r.pmStart),
      round4(r.pmEnd),
      round4(r.pmMonth),
      round4(r.pmNow),
      round4(r.difference),
      round4(r.differenceNow),
      r.differenceEgp,
      CHECK_LABELS[r.check],
      r.revenueMonth,
      r.revenueToDate,
      r.claimedMonth,
      r.revenueMonth === null || r.claimedMonth === null
        ? null
        : Math.round((r.claimedMonth - r.revenueMonth) * 100) / 100,
      round4(approvedTotal(r, approved)),
      { t: "n", f: `AH${index + 2}-P${index + 2}` },
      r.valueFile === null ? null : { t: "n", f: `K${index + 2}*AI${index + 2}` },
      r.invoiceEgp === null || r.share === null
        ? null
        : { t: "n", f: `M${index + 2}*O${index + 2}*AI${index + 2}` },
      r.note,
    ]),
    total,
  ];
}

const FILE_WIDTHS = [
  9, 8, 14, 14, 12, 11, 15, 13, 22, 12, 15, 15, 17, 15, 12, 11, 11, 11, 17, 15, 11, 11, 11, 11, 11,
  12, 12, 17, 22, 17, 17, 17, 15, 18, 12, 17, 17, 50,
];

/** A tab name Excel accepts: 31 characters, none of its reserved ones, each once. */
function tabName(name: string, taken: Set<string>): string {
  const base =
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[\\/?*[\]:]/g, " ")
      .trim()
      .slice(0, 28) || "Invoice";
  let out = base;
  for (let n = 2; taken.has(out.toLowerCase()); n++) out = `${base} ${n}`;
  taken.add(out.toLowerCase());
  return out;
}

export function reviewWorkbook(
  monthLabel: string,
  summary: FileSummary[],
  rows: ReviewRow[],
  approved: Approved = {},
): SheetGrid[] {
  const taken = new Set(["summary", "not found in the tool"]);
  const found = rows.filter((row) => row.found);
  const missing = rows.filter((row) => !row.found);
  const sheets: SheetGrid[] = [
    {
      name: "Summary",
      grid: [
        [`Contractor invoices against the PM progress, ${monthLabel}`],
        [],
        [
          "Invoice file",
          "Lines in the file",
          "Lines listed (moved or still open)",
          "Not found in the tool",
          "Moved this month",
          "Invoice value worked out (EGP)",
          "Claimed this month in the file (EGP)",
          "Contractor ahead of PM, in agreement money (EGP)",
          "Revenue of the month, PM progress (EGP)",
          "Revenue of the month, contractor progress (EGP)",
          "Moved: same as PM",
          "Moved: contractor ahead of PM",
          "Moved: PM ahead of contractor",
        ],
        ...summary.map((s): Cell[] => [
          s.file,
          s.read,
          s.listed,
          s.notFound,
          s.moved,
          s.invoiceValue,
          s.claimed,
          s.aheadEgp,
          s.revenueMonth,
          s.claimedMonth,
          s.same,
          s.contractorAhead,
          s.pmAhead,
        ]),
        [],
        ["How the figures are worked out"],
        [
          "Revenue = case invoice before VAT x (agreement / dry cost of the case) x progress. Invoice 200, dry cost 100, agreement 50, 25% done = 25.",
        ],
        [
          "The progress is the PM's: start of month is the figure the case began the month with, end of month the figure it began the next month with.",
        ],
        [
          "A case has one PM figure, so two agreements of a case carry the same one. The contractor's own figures are beside it to compare.",
        ],
        [
          "Invoice value worked out = the value in the file x (contractor total - before); the value is the one with its tax where the file has that column. Claimed / worked out shows what the file adds on top (1.14 = 14% tax).",
        ],
        [
          "To try a figure: on a file's tab change APPROVED TOTAL (it starts as the contractor's total). Approved this month, the approved invoice value, the revenue on it and the totals at the bottom follow.",
        ],
        [
          "A serial held by two agreements gives a row per agreement; the file's own figures are on the first.",
        ],
        [
          "An agreement is found by system (GS / OD) + contractor + serial. Lines at 100% that did not move are left out.",
        ],
      ],
      widths: [40, 12, 16, 14, 12, 20, 20, 22, 22, 24, 14, 16, 16],
      percent: [],
      money: [5, 6, 7, 8, 9],
      from: 3,
    },
  ];
  const files = [...new Set(found.map((row) => row.file))];
  for (const file of files) {
    sheets.push({
      name: tabName(file, taken),
      grid: fileGrid(
        found.filter((row) => row.file === file),
        approved,
      ),
      widths: FILE_WIDTHS,
      percent: [14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 33, 34],
      money: [10, 11, 12, 13, 18, 19, 27, 29, 30, 31, 32, 35, 36],
      from: 1,
    });
  }
  sheets.push({
    name: "Not found in the tool",
    grid: [
      [
        "Invoice file",
        "Tab",
        "System",
        "Serial",
        "Unit",
        "Works",
        "Value in the file",
        "Contractor: before",
        "Contractor: this month",
        "Contractor: total",
        "Note",
      ],
      ...missing.map((r): Cell[] => [
        r.file,
        r.tab,
        r.system,
        serial(r.serial),
        r.unitFile,
        r.works,
        r.valueFile,
        round4(r.before),
        round4(r.month),
        round4(r.total),
        r.note,
      ]),
    ],
    widths: [34, 30, 8, 10, 14, 36, 16, 12, 12, 12, 44],
    percent: [7, 8, 9],
    money: [6],
    from: 1,
  });
  return sheets;
}

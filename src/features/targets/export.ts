// The Targets list as an Excel workbook: pure, so its layout is unit-tested.
// The browser turns these sheets into a file (components/targets-export.tsx).

export type TargetExportRow = {
  pm: string;
  unit: string;
  caseRef: string;
  scope: string;
  stream: string;
  contractor: string;
  deadline: string;
  invoiceEgp: number;
  start: number;
  toAdd: number;
  target: number;
  now: number;
  targetEgp: number;
  achievedEgp: number;
  contractorTarget: number | null;
  contractorNow: number | null;
};

type Cell = string | number | null;
export type ExportSheet = {
  name: string;
  rows: Cell[][];
  /** Zero-based columns holding 0–1 fractions, shown as percentages. */
  percentColumns: number[];
  /** Zero-based columns holding EGP amounts. */
  moneyColumns: number[];
  widths: number[];
  /** Rows above the first data row (title + headings). */
  headerRows: number;
};

const HEAD = [
  "PM",
  "Unit",
  "Case",
  "Scope",
  "Stream",
  "Contractor",
  "Deadline",
  "Invoice (EGP)",
  "Progress at start",
  "To add",
  "Target progress",
  "Progress now",
  "Difference",
  "Contractor target",
  "Contractor now",
  "Target (EGP)",
  "Achieved (EGP)",
  "Difference (EGP)",
];
const WIDTHS = [22, 14, 12, 26, 16, 22, 12, 16, 12, 10, 12, 12, 11, 12, 12, 15, 15, 15];
const PERCENT = [8, 9, 10, 11, 12, 13, 14];
const MONEY = [7, 15, 16, 17];
const SUMMARY_HEAD = [
  "PM",
  "Cases",
  "Invoice (EGP)",
  "Progress at start",
  "Target progress",
  "Progress now",
  "Difference",
  "Target (EGP)",
  "Achieved (EGP)",
  "Difference (EGP)",
];

const round = (value: number) => Math.round(value * 100) / 100;
const by = (a: TargetExportRow, b: TargetExportRow) =>
  a.pm.localeCompare(b.pm) ||
  a.unit.localeCompare(b.unit, undefined, { numeric: true }) ||
  a.caseRef.localeCompare(b.caseRef);

function line(r: TargetExportRow): Cell[] {
  return [
    r.pm,
    r.unit,
    r.caseRef,
    r.scope,
    r.stream,
    r.contractor,
    r.deadline,
    round(r.invoiceEgp),
    r.start,
    r.toAdd,
    r.target,
    r.now,
    r.now - r.target,
    r.contractorTarget,
    r.contractorNow,
    round(r.targetEgp),
    round(r.achievedEgp),
    round(r.achievedEgp - r.targetEgp),
  ];
}

/** Totals of a set of rows; progress is weighted by invoice amount. */
function totals(rows: TargetExportRow[]) {
  const invoice = rows.reduce((sum, r) => sum + r.invoiceEgp, 0);
  const weighted = (pick: (r: TargetExportRow) => number) =>
    invoice > 0 ? rows.reduce((sum, r) => sum + pick(r) * r.invoiceEgp, 0) / invoice : null;
  const target = weighted((r) => r.target);
  const now = weighted((r) => r.now);
  const targetEgp = rows.reduce((sum, r) => sum + r.targetEgp, 0);
  const achievedEgp = rows.reduce((sum, r) => sum + r.achievedEgp, 0);
  return {
    cases: rows.length,
    invoice: round(invoice),
    start: weighted((r) => r.start),
    target,
    now,
    diff: target === null || now === null ? null : now - target,
    targetEgp: round(targetEgp),
    achievedEgp: round(achievedEgp),
    diffEgp: round(achievedEgp - targetEgp),
  };
}

function listSheet(name: string, title: string, rows: TargetExportRow[]): ExportSheet {
  const t = totals(rows);
  return {
    name,
    rows: [
      [title],
      HEAD,
      ...rows.map(line),
      [
        "Total",
        `${t.cases} case${t.cases === 1 ? "" : "s"}`,
        "",
        "",
        "",
        "",
        "",
        t.invoice,
        t.start,
        t.target === null || t.start === null ? null : t.target - t.start,
        t.target,
        t.now,
        t.diff,
        null,
        null,
        t.targetEgp,
        t.achievedEgp,
        t.diffEgp,
      ],
    ],
    percentColumns: PERCENT,
    moneyColumns: MONEY,
    widths: WIDTHS,
    headerRows: 2,
  };
}

/** Excel refuses these in a tab name, and more than 31 characters. */
export function sheetName(name: string, taken: Set<string>): string {
  const base =
    name
      .replace(/[\\/?*[\]:]/g, " ")
      .trim()
      .slice(0, 31) || "Sheet";
  let candidate = base;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    candidate = base.slice(0, 31 - suffix.length) + suffix;
  }
  taken.add(candidate.toLowerCase());
  return candidate;
}

/**
 * The sheets of the workbook.
 * - A PM's own list: one sheet.
 * - Everyone's (`perPm`): a summary by PM, every case on one sheet sorted by
 *   PM, then one sheet per PM, so the figures can be worked on together or
 *   sent one by one.
 */
export function targetSheets(
  rows: TargetExportRow[],
  monthLabel: string,
  perPm: boolean,
): ExportSheet[] {
  const sorted = [...rows].sort(by);
  if (!perPm) return [listSheet("My targets", `My targets — ${monthLabel}`, sorted)];

  const groups = new Map<string, TargetExportRow[]>();
  for (const row of sorted) groups.set(row.pm, [...(groups.get(row.pm) ?? []), row]);
  const all = totals(sorted);
  const summaryLine = (label: string, t: ReturnType<typeof totals>): Cell[] => [
    label,
    t.cases,
    t.invoice,
    t.start,
    t.target,
    t.now,
    t.diff,
    t.targetEgp,
    t.achievedEgp,
    t.diffEgp,
  ];
  const taken = new Set<string>(["by pm", "all cases"]);
  return [
    {
      name: "By PM",
      rows: [
        [`Targets by PM — ${monthLabel}`],
        SUMMARY_HEAD,
        ...[...groups].map(([pm, list]) => summaryLine(pm, totals(list))),
        summaryLine("Total", all),
      ],
      percentColumns: [3, 4, 5, 6],
      moneyColumns: [2, 7, 8, 9],
      widths: [24, 8, 16, 12, 12, 12, 11, 15, 15, 15],
      headerRows: 2,
    },
    listSheet("All cases", `Targets, every case — ${monthLabel}`, sorted),
    ...[...groups].map(([pm, list]) =>
      listSheet(sheetName(pm, taken), `${pm} — ${monthLabel} targets`, list),
    ),
  ];
}

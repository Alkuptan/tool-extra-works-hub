// Reads an iGouna report. The downloads are HTML tables saved with an .xls
// extension, so they are parsed as text — no Excel library is involved.
// Pure functions with no browser or server dependency: the same code runs in
// the Import screen and in the unit tests.

export type ReportType = "invoice_detail" | "invoice_summary" | "agreement";
export type FinanceSystem = "GS" | "RE";

export type ParsedReport = {
  reportType: ReportType;
  /** Stated in the file's header, or null when the file does not say (Invoice Detail). */
  financeSystem: FinanceSystem | null;
  /** Rows ready for the database import functions: keys are column names there. */
  rows: Record<string, string>[];
  /** Data rows that were skipped because they had no usable key. */
  skipped: number;
  dateFrom: string | null;
  dateTo: string | null;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decode(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole);
}

/** Cell text of every row of the LAST table in the document. */
export function lastTableRows(html: string): string[][] {
  const start = html.toLowerCase().lastIndexOf("<table");
  if (start < 0) return [];
  const table = html.slice(start);
  const rows: string[][] = [];
  const rowPattern = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellPattern = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
  for (const row of table.matchAll(rowPattern)) {
    const cells: string[] = [];
    for (const cell of (row[1] ?? "").matchAll(cellPattern)) {
      cells.push(
        decode((cell[1] ?? "").replace(/<[^>]*>/g, " "))
          .replace(/\s+/g, " ")
          .trim(),
      );
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

function detectFinanceSystem(html: string): FinanceSystem | null {
  // The company block sits above the data table.
  const head = html.slice(0, Math.max(0, html.toLowerCase().lastIndexOf("<table")));
  const gs = /El Gouna Services/i.test(head);
  const re = /Orascom Development Egypt/i.test(head);
  if (gs === re) return null; // neither, or (never seen) both
  return gs ? "GS" : "RE";
}

function cleanNumber(text: string | undefined): string {
  const value = (text ?? "").replace(/,/g, "").replace(/%$/, "").trim();
  return /^-?\d+(\.\d+)?$/.test(value) ? value : "";
}

function cleanInteger(text: string | undefined): string {
  const value = cleanNumber(text);
  return /^-?\d+(\.0+)?$/.test(value) ? String(Math.trunc(Number(value))) : "";
}

/** YYYY-MM-DD from either YYYY-MM-DD or DD/MM/YYYY (the two shapes iGouna uses). */
export function cleanDate(text: string | undefined): string {
  const value = (text ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(value);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  return "";
}

type Kind = "int" | "num" | "date" | "text" | "ratio";
type ColumnMap = Record<string, { to: string; kind: Kind }>;

// iGouna header -> database column. Headers not listed are ignored.
const INVOICE_DETAIL: ColumnMap = {
  "Invoice ID": { to: "invoice_id", kind: "int" },
  "Qt.ID": { to: "quotation_id", kind: "int" },
  Date: { to: "invoice_date", kind: "date" },
  "Client ID": { to: "client_id", kind: "int" },
  Client: { to: "client_name", kind: "text" },
  "Unit ID": { to: "igouna_unit_id", kind: "int" },
  Unit: { to: "unit_code", kind: "text" },
  Sector: { to: "sector", kind: "text" },
  "Unit Type": { to: "unit_type", kind: "text" },
  Service: { to: "service", kind: "text" },
  SubTotal: { to: "subtotal_currency", kind: "num" },
  "Base SubTotal": { to: "amount_before_vat_egp", kind: "num" },
  Discount: { to: "discount", kind: "num" },
  Tax: { to: "vat_currency", kind: "num" },
  Total: { to: "total_currency", kind: "num" },
  "Sub Amount": { to: "total_incl_vat_egp", kind: "num" },
  Rate: { to: "rate", kind: "num" },
  "Agr SubTotal": { to: "agreement_subtotal_egp", kind: "num" },
  "Agr Total": { to: "agreement_total_egp", kind: "num" },
  "Base Cost": { to: "dry_cost_egp", kind: "num" },
  "Base Cost before Tax": { to: "dry_cost_before_tax_egp", kind: "num" },
  "Completion Ratio": { to: "igouna_completion_ratio", kind: "ratio" },
  "Completion Date": { to: "igouna_completion_date", kind: "date" },
};

const INVOICE_SUMMARY: ColumnMap = {
  "Invoice ID": { to: "invoice_id", kind: "int" },
  "Quotation ID": { to: "quotation_id", kind: "int" },
  Date: { to: "invoice_date", kind: "date" },
  ClientID: { to: "client_id", kind: "int" },
  Client: { to: "client_name", kind: "text" },
  UnitID: { to: "igouna_unit_id", kind: "int" },
  Unit: { to: "unit_code", kind: "text" },
  Service: { to: "service", kind: "text" },
  Subtotal: { to: "subtotal_currency", kind: "num" },
  Tax: { to: "vat_currency", kind: "num" },
  Total: { to: "total_currency", kind: "num" },
  Rate: { to: "rate", kind: "num" },
  "Subtotal (EGP)": { to: "amount_before_vat_egp", kind: "num" },
  "Total (EGP)": { to: "total_incl_vat_egp", kind: "num" },
};

const AGREEMENT: ColumnMap = {
  "Agr.ID": { to: "agreement_id", kind: "int" },
  "Inv.ID": { to: "invoice_id", kind: "int" },
  "Qt.ID": { to: "quotation_id", kind: "int" },
  "Subcontract Serial": { to: "subcontract_serial", kind: "text" },
  "Job Number": { to: "job_number", kind: "text" },
  SubContractor: { to: "subcontractor", kind: "text" },
  Engineer: { to: "engineer", kind: "text" },
  Period: { to: "period_days", kind: "int" },
  Date: { to: "agreement_date", kind: "date" },
  Currency: { to: "currency", kind: "text" },
  Rate: { to: "rate", kind: "num" },
  Total: { to: "total", kind: "num" },
};

const REPORTS: { type: ReportType; key: string; marker: string; columns: ColumnMap }[] = [
  // "Base SubTotal" exists only in the Invoice Detail report.
  { type: "invoice_detail", key: "invoice_id", marker: "Base SubTotal", columns: INVOICE_DETAIL },
  {
    type: "invoice_summary",
    key: "invoice_id",
    marker: "Subtotal (EGP)",
    columns: INVOICE_SUMMARY,
  },
  { type: "agreement", key: "agreement_id", marker: "Subcontract Serial", columns: AGREEMENT },
];

function convert(text: string | undefined, kind: Kind): string {
  switch (kind) {
    case "int":
      return cleanInteger(text);
    case "num":
      return cleanNumber(text);
    case "date":
      return cleanDate(text);
    case "ratio": {
      // iGouna gives a percent (0–100); the register stores a fraction.
      const value = cleanNumber(text);
      return value === "" ? "" : String(Number(value) / 100);
    }
    default:
      return (text ?? "").trim();
  }
}

export class ReportError extends Error {}

export function parseReport(html: string): ParsedReport {
  const table = lastTableRows(html);
  // The header is the first row that carries one of the marker columns; the
  // Invoice Summary and Agreement reports put a totals row above it.
  let headerIndex = -1;
  let report: (typeof REPORTS)[number] | undefined;
  for (let i = 0; i < Math.min(table.length, 10) && !report; i++) {
    report = REPORTS.find((candidate) => table[i]!.includes(candidate.marker));
    if (report) headerIndex = i;
  }
  if (!report) {
    throw new ReportError(
      "This does not look like an iGouna Invoice Detail, Invoice Summary or Agreement report.",
    );
  }

  const header = table[headerIndex]!;
  const positions = Object.entries(report.columns)
    .map(([name, target]) => ({ index: header.indexOf(name), ...target }))
    .filter((column) => column.index >= 0);

  const dateColumn = report.type === "agreement" ? "agreement_date" : "invoice_date";
  const rows: Record<string, string>[] = [];
  let skipped = 0;
  let dateFrom: string | null = null;
  let dateTo: string | null = null;

  for (const cells of table.slice(headerIndex + 1)) {
    const row: Record<string, string> = {};
    for (const column of positions) row[column.to] = convert(cells[column.index], column.kind);
    if (!row[report.key]) {
      // totals and blank lines have no key
      if (cells.some((cell) => cell !== "")) skipped += 1;
      continue;
    }
    const date = row[dateColumn];
    if (date) {
      if (!dateFrom || date < dateFrom) dateFrom = date;
      if (!dateTo || date > dateTo) dateTo = date;
    }
    rows.push(row);
  }
  if (rows.length === 0) throw new ReportError("The report has no data rows.");

  return {
    reportType: report.type,
    financeSystem: detectFinanceSystem(html),
    rows,
    skipped,
    dateFrom,
    dateTo,
  };
}

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  invoice_detail: "Invoice Detail",
  invoice_summary: "Invoice Summary",
  agreement: "Agreement Report",
};

/** The key pairs the server uses to judge whether the file fits the chosen finance system. */
export function previewKeys(report: ParsedReport): { id: string; ref: string }[] {
  const idKey = report.reportType === "agreement" ? "agreement_id" : "invoice_id";
  const refKey = report.reportType === "agreement" ? "invoice_id" : "quotation_id";
  return report.rows.map((row) => ({ id: row[idKey]!, ref: row[refKey] || "0" }));
}

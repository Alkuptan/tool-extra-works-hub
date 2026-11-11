// Turns the two monthly finance workbooks into finance lines. Pure: it gets the
// sheet as rows of cells (SheetJS `sheet_to_json(ws, { header: 1 })` in the
// browser) and returns plain data, so it is unit-tested without Excel.
//
//   GS: "AD Deferred as of …", tab "GS Deferred" — one row per invoice.
//   RE: "Extra Work Deferred revenue analysis as of …", tab "E.WORK …" — one row
//       per quotation; finance POC per month under a "POC" group heading.

export type FinanceSystem = "GS" | "RE";

export type FinanceLine = {
  key: number; // invoice ID (GS) or quotation ID (RE)
  amount: number;
  remaining: number;
  poc?: number; // RE only; GS is implied by what remains
  unit?: string;
  client?: string;
  date?: string; // ISO
};

export type ParsedFinance = {
  system: FinanceSystem;
  sheetName: string;
  lines: FinanceLine[];
  totalAmount: number;
  totalRemaining: number;
  open: number; // lines with something still deferred
  pocMonth?: string; // RE: the latest month with finance POC
};

export class FinanceFileError extends Error {}

type Cell = unknown;

/** Which tab to read, and for which system. Null when the workbook has neither. */
export function pickSheet(sheetNames: string[]): { name: string; system: FinanceSystem } | null {
  const gs = sheetNames.find((n) => /^\s*GS\s+Deferred\s*$/i.test(n));
  if (gs) return { name: gs, system: "GS" };
  const re = sheetNames.find((n) => /^\s*E\.?\s*WORK/i.test(n));
  if (re) return { name: re, system: "RE" };
  return null;
}

function text(cell: Cell): string {
  return cell === null || cell === undefined ? "" : String(cell).trim();
}

function num(cell: Cell): number | null {
  if (typeof cell === "number" && Number.isFinite(cell)) return cell;
  if (typeof cell === "string" && /^-?[\d,]+(\.\d+)?$/.test(cell.trim())) {
    return Number(cell.replace(/,/g, ""));
  }
  return null;
}

function isoDate(cell: Cell): string | undefined {
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    // SheetJS gives local midnight; read the calendar date as written.
    const y = cell.getFullYear();
    const m = String(cell.getMonth() + 1).padStart(2, "0");
    const d = String(cell.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return undefined;
}

function findHeader(rows: Cell[][], test: (cells: string[]) => boolean): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    if (test((rows[i] ?? []).map(text))) return i;
  }
  return -1;
}

function column(header: string[], pattern: RegExp, what: string): number {
  const index = header.findIndex((h) => pattern.test(h));
  if (index < 0) throw new FinanceFileError(`The file has no "${what}" column.`);
  return index;
}

function totals(
  system: FinanceSystem,
  sheetName: string,
  lines: FinanceLine[],
  pocMonth?: string,
): ParsedFinance {
  if (lines.length === 0) throw new FinanceFileError("No invoice or quotation rows were found.");
  const keys = new Set<number>();
  for (const line of lines) {
    if (keys.has(line.key)) {
      throw new FinanceFileError(
        `${system === "GS" ? "Invoice" : "Quotation"} ${line.key} appears twice.`,
      );
    }
    keys.add(line.key);
  }
  return {
    system,
    sheetName,
    lines,
    totalAmount: lines.reduce((sum, l) => sum + l.amount, 0),
    totalRemaining: lines.reduce((sum, l) => sum + l.remaining, 0),
    open: lines.filter((l) => l.remaining > 0.5).length,
    pocMonth,
  };
}

export function parseGs(rows: Cell[][], sheetName = "GS Deferred"): ParsedFinance {
  const h = findHeader(rows, (cells) => cells.some((c) => /amount\s*remaining/i.test(c)));
  if (h < 0) throw new FinanceFileError('The GS Deferred tab has no "Amount Remaining" heading.');
  const header = (rows[h] ?? []).map(text);
  const key = column(header, /^id\s*inv/i, "ID Inv.");
  const amount = column(header, /^inv\.?\s*am/i, "Inv. Amount");
  const remaining = column(header, /amount\s*remaining/i, "Amount Remaining");
  const date = header.findIndex((c) => /^date$/i.test(c));
  const client = header.findIndex((c) => /^description$/i.test(c));
  const unit = header.findIndex((c) => /^unit$/i.test(c));

  const lines: FinanceLine[] = [];
  for (const row of rows.slice(h + 1)) {
    const id = num(row[key]);
    if (id === null || !Number.isInteger(id) || id <= 0) continue; // blank and total rows
    lines.push({
      key: id,
      amount: num(row[amount]) ?? 0,
      remaining: num(row[remaining]) ?? 0,
      unit: unit >= 0 ? text(row[unit]) || undefined : undefined,
      client: client >= 0 ? text(row[client]) || undefined : undefined,
      date: date >= 0 ? isoDate(row[date]) : undefined,
    });
  }
  return totals("GS", sheetName, lines);
}

export function parseRe(rows: Cell[][], sheetName = "E.WORK"): ParsedFinance {
  const h = findHeader(rows, (cells) => cells.some((c) => /^quotation\s*#?$/i.test(c)));
  if (h < 0) throw new FinanceFileError('The E.WORK tab has no "Quotation #" heading.');
  const header = (rows[h] ?? []).map(text);
  const groups = (rows[h - 1] ?? []).map(text);
  const key = column(header, /^quotation\s*#?$/i, "Quotation #");
  const value = column(header, /deferr?e?d\s*revenue/i, "Deferred Revenue");
  const balance = column(header, /^balance$/i, "Balance");
  const unit = header.findIndex((c) => /^unit/i.test(c));

  // The POC months sit under the "POC" group heading, up to the "Revenue" one.
  const pocStart = groups.findIndex((g) => /^poc$/i.test(g));
  const revenueStart = groups.findIndex((g, i) => i > pocStart && /^revenue$/i.test(g));
  if (pocStart < 0 || revenueStart < 0) {
    throw new FinanceFileError('The E.WORK tab has no "POC" and "Revenue" month groups.');
  }

  const lines: FinanceLine[] = [];
  let latestCol = -1;
  for (const row of rows.slice(h + 1)) {
    const id = num(row[key]);
    if (id === null || !Number.isInteger(id) || id <= 0) continue;
    let poc: number | undefined;
    for (let c = revenueStart - 1; c >= pocStart; c--) {
      const v = num(row[c]);
      if (v !== null) {
        poc = v;
        latestCol = Math.max(latestCol, c);
        break;
      }
    }
    lines.push({
      key: id,
      amount: num(row[value]) ?? 0,
      remaining: num(row[balance]) ?? 0,
      poc,
      unit: unit >= 0 ? text(row[unit]) || undefined : undefined,
    });
  }
  const pocMonth = latestCol >= 0 ? isoDate(rows[h]?.[latestCol]) : undefined;
  return totals("RE", sheetName, lines, pocMonth);
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/** The month a file is "as of", read from its name ("as of Nov 01, 2026", "as of 31Oct 2026"). */
export function asOfFromFileName(name: string): string | null {
  const after = name.split(/as\s+of/i)[1] ?? "";
  const monthFirst = after.match(/([A-Za-z]{3})[a-z]*\.?\s*(\d{1,2}),?\s*(\d{4})/);
  const dayFirst = after.match(/(\d{1,2})\s*([A-Za-z]{3})[a-z]*\.?,?\s*(\d{4})/);
  let y: number, m: number | undefined, d: number;
  if (dayFirst) {
    d = Number(dayFirst[1]);
    m = MONTHS[dayFirst[2]!.toLowerCase()];
    y = Number(dayFirst[3]);
  } else if (monthFirst) {
    m = MONTHS[monthFirst[1]!.toLowerCase()];
    d = Number(monthFirst[2]);
    y = Number(monthFirst[3]);
  } else {
    return null;
  }
  if (!m || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Reads the three workbooks behind the planning workbook's "RE Status" table,
// the way its Power Query did (docs/SPEC.md → thing 16). Pure: it is given the
// tab names and a way to get one tab's rows (SheetJS
// `sheet_to_json(ws, { header: 1, raw: true })`, counted from column A), and
// returns plain rows, so it is unit-tested without Excel.
//
//   sales     — "00 All Sales": tabs "2020 and Below", "2021 and above", "Reserved"
//   handovers — "2025 HOs": every year tab ("2024", "2025", …)
//   readiness — "Ready Units Actual Notification": the Readiness6 table
//   inventory — "Inventory Compiled Sheet": every unit being built, sold or not

export type UnitSource = "sales" | "handovers" | "readiness" | "inventory";

export const UNIT_SOURCES: Record<UnitSource, string> = {
  sales: "All Sales",
  handovers: "Client Relations handovers",
  readiness: "Ready Units",
  inventory: "Inventory",
};

/** One unit as read from a file: unit code + the fields that file fills. Blanks are left out. */
export type UnitRow = { unit: string } & Record<string, string>;

export type ParsedUnits = {
  source: UnitSource;
  tabs: string[];
  rows: UnitRow[];
  /** Rows of the file that named a unit more than once (only one is kept). */
  repeated: number;
};

export class UnitFileError extends Error {}

type Cell = unknown;
type GetRows = (sheetName: string) => Cell[][];

const SALES_TABS = ["2020 and below", "2021 and above", "reserved"];
const YEAR_TAB = /^\s*(\d{4})\s*$/;
const INVENTORY_TAB = /^inventory compiled/;

function text(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  return String(cell).replace(/\s+$/u, "").replace(/^\s+/u, "");
}

/** A calendar date as YYYY-MM-DD, from an Excel serial, a Date, or d/m/yyyy text. */
export function excelDate(cell: Cell): string | undefined {
  if (typeof cell === "number" && Number.isFinite(cell) && cell > 1) {
    // Serial days since 1899-12-30. The time part is dropped (as Power Query's
    // "type date" does); the tiny nudge absorbs floating-point noise.
    const days = Math.floor(cell + 1e-6);
    const ms = Date.UTC(1899, 11, 30) + days * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    const y = cell.getFullYear();
    const m = String(cell.getMonth() + 1).padStart(2, "0");
    const d = String(cell.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const t = text(cell);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return undefined;
}

function number(cell: Cell): string | undefined {
  if (typeof cell === "number" && Number.isFinite(cell)) return String(cell);
  const t = text(cell).replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? t : undefined;
}

function isUnitCode(code: string): boolean {
  return code !== "" && code !== "0" && code.toLowerCase() !== "unit";
}

function findHeader(
  rows: Cell[][],
  test: (cells: string[]) => boolean,
  within = 30,
): { index: number; header: string[] } | null {
  for (let i = 0; i < Math.min(rows.length, within); i++) {
    const header = (rows[i] ?? []).map((c) => text(c).replace(/\s+/g, " "));
    if (test(header)) return { index: i, header };
  }
  return null;
}

function col(header: string[], pattern: RegExp): number {
  return header.findIndex((h) => pattern.test(h));
}

function need(index: number, what: string, where: string): number {
  if (index < 0) throw new UnitFileError(`The tab "${where}" has no "${what}" column.`);
  return index;
}

function put(row: UnitRow, field: string, value: string | undefined) {
  if (value !== undefined && value !== "") row[field] = value;
}

/** Which of the three files this workbook is, from its tab names. */
export function detectUnitSource(sheetNames: string[]): UnitSource | null {
  const lower = sheetNames.map((n) => n.trim().toLowerCase());
  if (SALES_TABS.slice(0, 2).some((t) => lower.includes(t))) return "sales";
  if (lower.includes("readiness")) return "readiness";
  if (lower.some((n) => INVENTORY_TAB.test(n))) return "inventory";
  if (sheetNames.some((n) => YEAR_TAB.test(n))) return "handovers";
  return null;
}

export function parseUnitWorkbook(sheetNames: string[], getRows: GetRows): ParsedUnits {
  const source = detectUnitSource(sheetNames);
  if (!source) {
    throw new UnitFileError(
      'This is not one of the unit files: no "2021 and above" tab (All Sales), no year tabs (handovers), no "Readiness" tab (Ready Units) and no "Inventory Compiled Sheet" tab (Inventory).',
    );
  }
  if (source === "sales") return parseSales(sheetNames, getRows);
  if (source === "handovers") return parseHandovers(sheetNames, getRows);
  if (source === "inventory") return parseInventory(sheetNames, getRows);
  return parseReadiness(sheetNames, getRows);
}

function parseSales(sheetNames: string[], getRows: GetRows): ParsedUnits {
  const tabs = sheetNames.filter((n) => SALES_TABS.includes(n.trim().toLowerCase()));
  const byUnit = new Map<string, UnitRow>();
  let seen = 0;
  for (const tab of tabs) {
    const rows = getRows(tab);
    const found = findHeader(
      rows,
      (h) => h.some((c) => /^unit$/i.test(c)) && h.some((c) => /^sub status$/i.test(c)),
      5,
    );
    if (!found)
      throw new UnitFileError(`The tab "${tab}" has no "Unit" and "Sub Status" headings.`);
    const { header, index } = found;
    const c = {
      project: need(col(header, /^project$/i), "Project", tab),
      unit: need(col(header, /^unit$/i), "Unit", tab),
      delivery: need(col(header, /^delivery date$/i), "Delivery Date", tab),
      status: need(col(header, /^sub status$/i), "Sub Status", tab),
      contract: need(col(header, /^contract date$/i), "Contract Date", tab),
      area: need(col(header, /^built up area/i), "Built Up Area", tab),
      grace: need(col(header, /^grace period/i), "Grace Period", tab),
    };
    for (const r of rows.slice(index + 1)) {
      const unit = text(r[c.unit]);
      if (!isUnitCode(unit)) continue;
      seen++;
      const row: UnitRow = { unit };
      put(row, "project", text(r[c.project]));
      put(row, "built_up_area", number(r[c.area]));
      put(row, "grace_period", number(r[c.grace]));
      put(row, "contract_date", excelDate(r[c.contract]));
      put(row, "delivery_date", excelDate(r[c.delivery]));
      put(row, "sales_status", text(r[c.status]));
      const key = unit.toLowerCase();
      const before = byUnit.get(key);
      // A unit on two tabs: the later contract wins.
      if (!before || (row.contract_date ?? "") >= (before.contract_date ?? "")) {
        byUnit.set(key, row);
      }
    }
  }
  return { source: "sales", tabs, rows: [...byUnit.values()], repeated: seen - byUnit.size };
}

function parseHandovers(sheetNames: string[], getRows: GetRows): ParsedUnits {
  const tabs = sheetNames.filter((n) => YEAR_TAB.test(n));
  type Ranked = { row: UnitRow; rank: string };
  const byUnit = new Map<string, Ranked>();
  let seen = 0;
  for (const tab of tabs) {
    const rows = getRows(tab);
    const found = findHeader(rows, (h) => h.some((c) => /^unit code \(adjusted\)/i.test(c)), 5);
    if (!found) throw new UnitFileError(`The tab "${tab}" has no "Unit Code (adjusted)" column.`);
    const { header, index } = found;
    const c = {
      unit: col(header, /^unit code \(adjusted\)/i),
      notice: need(col(header, /^hon\b/i), "HON Date", tab),
      status: need(col(header, /^status\b/i), "Status", tab),
      handover: need(col(header, /^ho date$/i), "HO Date", tab),
    };
    const year = YEAR_TAB.exec(tab)![1]!;
    rows.slice(index + 1).forEach((r, i) => {
      const unit = text(r[c.unit]);
      if (!isUnitCode(unit)) return;
      seen++;
      const row: UnitRow = { unit };
      put(row, "handover_notice_date", excelDate(r[c.notice]));
      put(row, "handover_date", excelDate(r[c.handover]));
      put(row, "cr_status", text(r[c.status]));
      // Latest handover date, then latest notice date, then latest tab, then lowest row.
      const rank = [
        row.handover_date ?? "0000-00-00",
        row.handover_notice_date ?? "0000-00-00",
        year,
        String(i).padStart(7, "0"),
      ].join("|");
      const key = unit.toLowerCase();
      const before = byUnit.get(key);
      if (!before || rank > before.rank) byUnit.set(key, { row, rank });
    });
  }
  return {
    source: "handovers",
    tabs,
    rows: [...byUnit.values()].map((v) => v.row),
    repeated: seen - byUnit.size,
  };
}

/** The Inventory Compiled Sheet: one line per unit, with its project and built-up area. */
function parseInventory(sheetNames: string[], getRows: GetRows): ParsedUnits {
  const tab = sheetNames.find((n) => INVENTORY_TAB.test(n.trim().toLowerCase()))!;
  const rows = getRows(tab);
  const found = findHeader(
    rows,
    (h) => h.some((c) => /^unit$/i.test(c)) && h.some((c) => /^projects?$/i.test(c)),
  );
  if (!found) throw new UnitFileError(`The tab "${tab}" has no "Unit" and "Projects" headings.`);
  const { header, index } = found;
  const c = {
    unit: col(header, /^unit$/i),
    project: col(header, /^projects?$/i),
    area: need(col(header, /^bua$/i), "BUA", tab),
  };
  const byUnit = new Map<string, UnitRow>();
  let seen = 0;
  for (const r of rows.slice(index + 1)) {
    const unit = text(r[c.unit]);
    if (!isUnitCode(unit)) continue;
    seen++;
    const row: UnitRow = { unit };
    put(row, "project", text(r[c.project]));
    put(row, "built_up_area", number(r[c.area]));
    byUnit.set(unit.toLowerCase(), row);
  }
  return {
    source: "inventory",
    tabs: [tab],
    rows: [...byUnit.values()],
    repeated: seen - byUnit.size,
  };
}

function parseReadiness(sheetNames: string[], getRows: GetRows): ParsedUnits {
  const tab = sheetNames.find((n) => n.trim().toLowerCase() === "readiness")!;
  const rows = getRows(tab);
  const found = findHeader(
    rows,
    (h) => h.some((c) => /^unit$/i.test(c)) && h.some((c) => /^readiness date$/i.test(c)),
  );
  if (!found)
    throw new UnitFileError(`The tab "${tab}" has no "Unit" and "Readiness Date" headings.`);
  const { header, index } = found;
  const c = {
    unit: col(header, /^unit$/i),
    ready: col(header, /^readiness date$/i),
    status: need(col(header, /^status$/i), "Status", tab),
    snag: need(col(header, /^qc snag list start date$/i), "QC Snag List Start Date", tab),
  };
  const byUnit = new Map<string, UnitRow>();
  let seen = 0;
  for (const r of rows.slice(index + 1)) {
    const unit = text(r[c.unit]);
    if (!isUnitCode(unit)) continue;
    seen++;
    const row: UnitRow = { unit };
    put(row, "readiness_date", excelDate(r[c.ready]));
    put(row, "snag_start_date", excelDate(r[c.snag]));
    put(row, "pm_status", text(r[c.status]));
    byUnit.set(unit.toLowerCase(), row);
  }
  return {
    source: "readiness",
    tabs: [tab],
    rows: [...byUnit.values()],
    repeated: seen - byUnit.size,
  };
}

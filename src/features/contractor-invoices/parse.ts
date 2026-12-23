/**
 * Reads the Red Sea contractors' invoice workbooks (plan 075). Pure: the
 * browser hands over each tab as rows of cells, the unit test does the same.
 *
 * Three layouts are known, each found by its headings, never by position:
 *  - "golf": the Golf project's statement of quotations, a progress column at
 *    the end of last month, "this month", and at the end of this month;
 *  - "marina-gs": the Marina statement for Gouna Services, previous and
 *    current progress side by side;
 *  - "marina-od": the Marina statement for OD Real Estate, lines numbered
 *    "OD (226)" with total / current / previous quantities.
 * A tab with none of them (a contract invoice, the owner's own notes) and a
 * hidden tab (last month's copy) are left out and named.
 */

export type Contractor = "golf" | "marina";
export type System = "GS" | "OD";
export type Layout = "golf" | "marina-gs" | "marina-od";

/** A tab as the browser reads it: every row from column A. */
export type Tab = { name: string; hidden: boolean; rows: unknown[][] };

/** One quotation of an invoice: progress as fractions (1 = 100%). */
export type FileLine = {
  tab: string;
  serial: string;
  unit: string;
  works: string;
  /** The quotation's value as the contractor writes it: with its tax where the file has that column. */
  value: number | null;
  before: number;
  month: number;
  total: number;
  /** What the contractor claims for the month, where the file has it. */
  claim: number | null;
};

export type ReadTab = { name: string; layout: Layout; lines: number; periodEnd: string | null };

export type ReadFile = {
  name: string;
  contractor: Contractor | null;
  system: System | null;
  tabs: ReadTab[];
  /** Tabs left out, with the reason. */
  skipped: { name: string; why: string }[];
  lines: FileLine[];
  /** Set on a month opened from what was saved: every line the file held. */
  linesRead?: number;
  /** Opened from a saved month, not read from a file. */
  saved?: boolean;
};

/** Arabic headings compared without their spelling variants. */
export function plain(value: unknown): string {
  return String(value ?? "")
    .replace(/ـ/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function number(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value).replace(/,/g, "").trim();
  if (text === "" || !/^-?\d+(\.\d+)?%?$/.test(text)) return null;
  const read = Number(text.replace("%", ""));
  return text.endsWith("%") ? read / 100 : read;
}

/** A progress figure: 0.35, or 35 where a file writes whole percentages. */
function share(value: unknown): number | null {
  const read = number(value);
  if (read === null) return null;
  return read > 1.0001 ? read / 100 : read;
}

function serialOf(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^OD\s*/i, "")
    .replace(/^\((\d+)\)$/, "$1")
    .replace(/\.0+$/, "")
    .trim();
}

const text = (value: unknown) => String(value ?? "").trim();
const round = (value: number) => Math.round(value * 1e6) / 1e6;

type Found = { layout: Layout; row: number; heads: string[] };

/** The row of headings of a known layout, looked for in the first rows of a tab. */
function findLayout(rows: unknown[][]): Found | null {
  for (let row = 0; row < Math.min(rows.length, 15); row++) {
    const heads = (rows[row] ?? []).map(plain);
    const current = heads.findIndex((h) => h.startsWith("نسبه الانجاز الحاليه"));
    if (current >= 0) {
      const previous = heads.some((h) => h.startsWith("نسبه الانجاز السابقه"));
      return { layout: previous ? "marina-gs" : "golf", row, heads };
    }
    if (heads.includes("الاجمالي") && heads.includes("الحالي") && heads.includes("السابق")) {
      return { layout: "marina-od", row, heads };
    }
  }
  return null;
}

/**
 * The column of a quotation's value with its tax, where a statement has one
 * ("the value after the taxes are added"): the contractor's invoice is worked
 * out on it, so the review is too. Looked for in the headings and the row
 * under them (the Gouna Services statement splits the heading in two rows).
 */
function withTax(tab: Tab, at: Found): number {
  for (const heads of [at.heads, (tab.rows[at.row + 1] ?? []).map(plain)]) {
    const found = heads.findIndex((h) => h.startsWith("قيمه المقايسه بعد زياده الضرا"));
    if (found >= 0) return found;
  }
  return -1;
}

const DAY = /(\d{1,2})\/(\d{1,2})\/(\d{4})/;

function golf(tab: Tab, at: Found): { lines: FileLine[]; periodEnd: string | null } | string {
  const { heads } = at;
  const month = heads.findIndex((h) => h === "نسبه الانجاز الحاليه");
  const dated = heads.flatMap((h, i) => (h.startsWith("نسبه الانجاز في") ? [i] : []));
  const before = dated.filter((i) => i < month).pop();
  const total = dated.find((i) => i > month);
  const serial = heads.findIndex((h) => h.includes("مسلسل المقايسه") || h === "رقم المقايسه");
  if (serial < 0 || before === undefined || total === undefined) {
    return "its serial or progress columns were not found";
  }
  const unit = heads.findIndex((h) => h.startsWith("رقم الفيلا") || h.startsWith("رقم الوحده"));
  const contracting = heads.findIndex((h) => h.includes("قطاع المقاولات"));
  const value =
    contracting >= 0 ? contracting : heads.findIndex((h) => h.startsWith("القيمه الماليه"));
  const claim = heads.findIndex((h) => h.startsWith("قيمه المستخلص"));
  const works = heads.findIndex((h) => h.startsWith("نوع الاعمال"));
  const day = DAY.exec(heads[total]);
  const periodEnd = day ? `${day[3]}-${day[2].padStart(2, "0")}-${day[1].padStart(2, "0")}` : null;

  const lines: FileLine[] = [];
  for (const r of tab.rows.slice(at.row + 1)) {
    const key = serialOf(r[serial]);
    const done = share(r[total]);
    if (key === "" || done === null) continue;
    const was = share(r[before]) ?? 0;
    lines.push({
      tab: tab.name.trim(),
      serial: key,
      unit: unit >= 0 ? text(r[unit]) : "",
      works: works >= 0 ? text(r[works]) : "",
      value: value >= 0 ? number(r[value]) : null,
      before: was,
      month: share(r[month]) ?? round(done - was),
      total: done,
      claim: claim >= 0 ? number(r[claim]) : null,
    });
  }
  return { lines, periodEnd };
}

function marinaGs(tab: Tab, at: Found): { lines: FileLine[]; periodEnd: null } | string {
  const { heads } = at;
  const serial = heads.findIndex((h) => h === "رقم المقايسه");
  const before = heads.findIndex((h) => h.startsWith("نسبه الانجاز السابقه"));
  const total = heads.findIndex((h) => h.startsWith("نسبه الانجاز الحاليه"));
  if (serial < 0 || before < 0) return "its serial or progress columns were not found";
  const unit = heads.findIndex((h) => h.startsWith("مكان المقايسه"));
  const taxed = withTax(tab, at);
  const value = taxed >= 0 ? taxed : heads.findIndex((h) => h.startsWith("قيمه المقايسه"));
  const claim = heads.findIndex((h) => h.includes("عن الفتره"));

  const lines: FileLine[] = [];
  for (const r of tab.rows.slice(at.row + 1)) {
    const key = serialOf(r[serial]);
    const done = share(r[total]);
    if (!/^\d+$/.test(key) || done === null) continue;
    const was = share(r[before]) ?? 0;
    lines.push({
      tab: tab.name.trim(),
      serial: key,
      unit: unit >= 0 ? text(r[unit]) : "",
      works: "",
      value: value >= 0 ? number(r[value]) : null,
      before: was,
      month: round(done - was),
      total: done,
      claim: claim >= 0 ? number(r[claim]) : null,
    });
  }
  return { lines, periodEnd: null };
}

const OD_SERIAL = /^\s*OD\s*\((\d+)\)\s*$/i;

function marinaOd(tab: Tab, at: Found): { lines: FileLine[]; periodEnd: null } | string {
  const { heads } = at;
  const total = heads.indexOf("الاجمالي");
  const month = heads.indexOf("الحالي");
  const before = heads.indexOf("السابق");
  const taxed = withTax(tab, at);
  const value = taxed >= 0 ? taxed : heads.findIndex((h) => h.startsWith("قيمه المقايسه الاصليه"));
  const above = (tab.rows[at.row - 1] ?? []).map(plain);
  const unit = above.findIndex((h) => h.startsWith("بيان التعاقد"));

  const lines: FileLine[] = [];
  for (const r of tab.rows.slice(at.row + 1)) {
    const cell = r.find((c) => typeof c === "string" && OD_SERIAL.test(c));
    const done = share(r[total]);
    if (cell === undefined || done === null) continue;
    const was = share(r[before]) ?? 0;
    lines.push({
      tab: tab.name.trim(),
      serial: OD_SERIAL.exec(String(cell))![1],
      unit: unit >= 0 ? text(r[unit]) : "",
      works: "",
      value: value >= 0 ? number(r[value]) : null,
      before: was,
      month: share(r[month]) ?? round(done - was),
      total: done,
      claim: null,
    });
  }
  return { lines, periodEnd: null };
}

const READERS = { golf, "marina-gs": marinaGs, "marina-od": marinaOd };

/** What the top of a tab and its name say about who it is from and for whom. */
function words(tab: Tab): string {
  return [tab.name, ...tab.rows.slice(0, 10).flat()].map(plain).join(" ");
}

/** Reads one workbook: the lines of its known tabs, and a guess of contractor and system. */
export function readInvoiceFile(name: string, tabs: Tab[]): ReadFile {
  const out: ReadFile = { name, contractor: null, system: null, tabs: [], skipped: [], lines: [] };
  let gs = 0;
  let od = 0;
  let golfWords = 0;
  let marinaWords = 0;
  for (const tab of tabs) {
    const at = findLayout(tab.rows);
    if (!at) {
      out.skipped.push({ name: tab.name.trim(), why: "not a statement of quotations" });
      continue;
    }
    if (tab.hidden) {
      out.skipped.push({ name: tab.name.trim(), why: "a hidden tab" });
      continue;
    }
    const read = READERS[at.layout](tab, at);
    if (typeof read === "string") {
      out.skipped.push({ name: tab.name.trim(), why: read });
      continue;
    }
    out.tabs.push({
      name: tab.name.trim(),
      layout: at.layout,
      lines: read.lines.length,
      periodEnd: read.periodEnd,
    });
    out.lines.push(...read.lines);

    const said = words(tab);
    if (said.includes("الجونه للخدمات")) gs += 1;
    else if (
      said.includes("القطاع العقاري") ||
      said.includes("الاداره الهندس") ||
      at.layout === "marina-od"
    ) {
      od += 1;
    }
    if (said.includes("الجولف")) golfWords += 1;
    else if (said.includes("المارينا") || at.layout !== "golf") marinaWords += 1;
    else golfWords += 1;
  }
  if (out.tabs.length > 0) {
    out.system = gs === 0 && od === 0 ? null : gs >= od ? "GS" : "OD";
    out.contractor = golfWords >= marinaWords ? "golf" : "marina";
  }
  return out;
}

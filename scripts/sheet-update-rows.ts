/**
 * Reading one row of the planning workbook's Main tab (used by
 * load-sheet-update.ts; no side effects, so it can be unit-tested).
 */
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

/** A real date cell as YYYY-MM-DD; text, zero dates and times-only are not dates. */
export function isoDate(v: unknown): string {
  if (!(v instanceof Date) || Number.isNaN(v.getTime())) return "";
  // SheetJS gives local-midnight dates; shift so the calendar day survives.
  const day = new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return day >= "2000-01-01" ? day : "";
}

/** A whole number of days above zero, else nothing. */
export function days(v: unknown): string {
  const n = typeof v === "number" ? v : Number.parseFloat(text(v));
  return Number.isFinite(n) && n > 0 && n < 5000 ? String(Math.round(n)) : "";
}

/** The sheet's project status as the tool's; Hold and Fees are left alone. */
export function sheetStatus(status: unknown, poc: number | null): string {
  const s = text(status).toLowerCase();
  if (s === "void") return "void";
  if (s === "cancelled") return "cancelled";
  if (s === "completed") return "completed";
  if (s === "not started") return "not_started";
  if (s === "in progress" || s === "on track" || s === "grace") {
    return (poc ?? 0) >= 1 ? "completed" : (poc ?? 0) > 0 ? "in_progress" : "not_started";
  }
  return "";
}

export function sheetStream(v: unknown): string {
  const s = text(v).toLowerCase();
  return s === "after delivery"
    ? "after_delivery"
    : s === "before delivery"
      ? "before_delivery"
      : "";
}

export type SheetRow = {
  invoice_id: string;
  pm_name: string;
  poc: string;
  fields: Record<string, string>;
  /** Taken only where the case has none (0068 fill_client_from_sheet). */
  client_name: string;
  client_email: string;
};

export function toRow(r: Record<string, unknown>): SheetRow | null {
  const invoice = text(r["Invoice #"]).replace(/[^0-9]/g, "");
  if (!invoice) return null;
  const pocRaw = r["Progress % Current"];
  const poc = typeof pocRaw === "number" && pocRaw >= 0 && pocRaw <= 1 ? pocRaw : null;
  return {
    invoice_id: invoice,
    // "current / former": the first name holds the case
    pm_name: text(r["Assigned PM"]).split("/")[0]?.trim() ?? "",
    poc: poc === null ? "" : String(Math.round(poc * 10000) / 10000),
    fields: {
      stream: sheetStream(r["EW"]),
      scope_of_work: text(r["Scope of work"]),
      zone: text(r["Zone"]),
      invoice_paid_on: isoDate(r["Invoice Paid on"]),
      actual_start: isoDate(r["Actual Start"]),
      actual_finish: isoDate(r["Actual Finish Date"]),
      contractual_duration_days: days(r["Contractual Duration"]),
      duration_days: days(r["Duration"]),
      handover_email_status: text(r["Handover Email Status"]),
      status: sheetStatus(r["Project Status"], poc),
    },
    client_name: text(r["Client Name"]).replace(/\s+/g, " "),
    // the After Delivery sheet only; several addresses may share the cell
    client_email: text(r["Client E-Mail"]).replace(/\s+/g, " "),
  };
}

/** Which planning workbook a file is, from its tab names. */
export type Book = {
  label: string;
  /** The tab that holds the list (as named in the file, spaces and all). */
  tab: string;
  /** Zero-based row of the headings on that tab. */
  headerRow: number;
  /** The finance system whose invoice numbers the list carries. */
  system: "GS" | "RE";
};

export function pickBook(tabs: string[]): Book | null {
  const main = tabs.find((t) => t.trim() === "Main");
  if (main) return { label: "After Delivery", tab: main, headerRow: 0, system: "GS" };
  const planning = tabs.find((t) => t.trim() === "Planning");
  if (planning) return { label: "Before Delivery", tab: planning, headerRow: 2, system: "RE" };
  return null;
}

/** Misspellings of PM names seen in the planning sheets, as "theirs (lower case) → ours". */
const PM_SPELLINGS: Record<string, string> = {
  "moahmed moatasem": "Mohamed Moatasem",
};

/**
 * Everyone the "Assigned PM" cell names, in the order written: "A / B" is
 * the PM, then the former PM. Used when the owner asks for the PMs to follow
 * the sheet (load-sheet-update --reassign-pms).
 */
export function sheetPmNames(cell: unknown): string[] {
  const names = String(cell ?? "")
    .split("/")
    .map((name) => name.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((name) => PM_SPELLINGS[name.toLowerCase()] ?? name);
  return [...new Set(names)];
}

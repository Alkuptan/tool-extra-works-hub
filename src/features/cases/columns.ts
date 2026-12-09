/**
 * The columns of All cases. The standard set and order is the same under
 * every filter; each person may show, hide and reorder columns for
 * themselves (kept in a cookie in their browser, so the server renders their
 * choice first time).
 */
import type { SortKey } from "./schema";

export type CaseColumn = {
  key: string;
  label: string;
  /** Pixel width, sized for the longest usual value. */
  width: number;
  right?: boolean;
  sort?: SortKey;
};

export const CASE_COLUMNS = [
  { key: "unit", label: "Unit", width: 128 },
  { key: "stream", label: "Stream", width: 136 },
  { key: "quotation", label: "Quotation", width: 104 },
  { key: "paid_on", label: "Invoice paid on", width: 136, sort: "invoice_paid_on" },
  { key: "amount", label: "Invoice amount", width: 128, right: true },
  { key: "scope", label: "Scope", width: 180 },
  { key: "status", label: "Status", width: 200, sort: "status" },
  { key: "pm", label: "PM", width: 160 },
  { key: "contractor", label: "Contractor", width: 180 },
  { key: "progress", label: "Progress", width: 96, right: true },
  { key: "max_contractual", label: "Max contractual", width: 140, sort: "max_contractual" },
  { key: "note", label: "Latest note", width: 300 },
  // not in the standard view; a person can add them
  { key: "case_ref", label: "Case", width: 120 },
  { key: "client", label: "Client", width: 180 },
  { key: "zone", label: "Zone", width: 140 },
  { key: "schedule", label: "Schedule", width: 148, sort: "schedule_status" },
  { key: "delayed_days", label: "Delayed days", width: 116, right: true, sort: "delayed_days" },
  { key: "max_planned", label: "Max planned", width: 128, sort: "max_planned" },
  { key: "backlog", label: "Backlog", width: 120, right: true },
  { key: "invoice_date", label: "Invoiced", width: 120, sort: "invoice_date" },
] as const satisfies readonly CaseColumn[];

export type CaseColumnKey = (typeof CASE_COLUMNS)[number]["key"];

/** The standard view, in order (owner, 2026-11-15). */
export const STANDARD_COLUMNS: CaseColumnKey[] = [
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
];

export const COLUMNS_COOKIE = "cases_columns";

const KNOWN = new Set<string>(CASE_COLUMNS.map((c) => c.key));

/**
 * A person's saved columns, from the cookie. Unknown names and repeats are
 * dropped; nothing usable left means the standard view.
 */
export function parseColumns(saved: string | null | undefined): CaseColumnKey[] {
  if (!saved) return STANDARD_COLUMNS;
  const seen = new Set<string>();
  const keys = saved
    .split(".")
    .filter((k) => KNOWN.has(k) && !seen.has(k) && Boolean(seen.add(k))) as CaseColumnKey[];
  return keys.length > 0 ? keys : STANDARD_COLUMNS;
}

export function columnByKey(key: CaseColumnKey): CaseColumn {
  return CASE_COLUMNS.find((c) => c.key === key) as CaseColumn;
}

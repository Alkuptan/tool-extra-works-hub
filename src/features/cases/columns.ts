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
  /** What the Columns menu calls it, when the heading alone would not say. */
  menuLabel?: string;
  /** Pixel width, sized for the longest usual value. */
  width: number;
  right?: boolean;
  sort?: SortKey;
};

export const CASE_COLUMNS = [
  { key: "unit", label: "Unit", width: 128, sort: "unit_code" },
  { key: "stream", label: "Stream", width: 136, sort: "stream" },
  { key: "quotation", label: "Quotation", width: 104, sort: "quotation_id" },
  { key: "paid_on", label: "Invoice paid on", width: 136, sort: "invoice_paid_on" },
  {
    key: "amount",
    label: "Invoice amount",
    width: 128,
    right: true,
    sort: "amount_before_vat_egp",
  },
  { key: "scope", label: "Scope", width: 180, sort: "scope_of_work" },
  { key: "status", label: "Status", width: 200, sort: "status" },
  { key: "pm", label: "PM", width: 160, sort: "pm_names" },
  { key: "contractor", label: "Contractor", width: 180, sort: "contractor" },
  { key: "progress", label: "Progress", width: 96, right: true, sort: "poc_current" },
  { key: "max_contractual", label: "Max contractual", width: 140, sort: "max_contractual" },
  { key: "note", label: "Latest note", width: 300, sort: "notes" },
  // not in the standard view; a person can add them
  { key: "case_ref", label: "Case", width: 120, sort: "case_ref" },
  { key: "actual_finish", label: "Actual finish", width: 132, sort: "actual_finish" },
  { key: "client", label: "Client", width: 180, sort: "client_name" },
  { key: "zone", label: "Zone", width: 140, sort: "zone" },
  { key: "schedule", label: "Schedule", width: 148, sort: "schedule_status" },
  { key: "delayed_days", label: "Delayed days", width: 116, right: true, sort: "delayed_days" },
  { key: "max_planned", label: "Max planned", width: 128, sort: "max_planned" },
  { key: "backlog", label: "Backlog", width: 120, right: true, sort: "backlog_egp" },
  { key: "invoice_date", label: "Invoiced", width: 120, sort: "invoice_date" },
  // the admin types it in the row; everyone else reads it (plan 051)
  {
    key: "contractual_days",
    label: "Contractual days",
    width: 184,
    right: true,
    sort: "contractual_duration_days",
  },
  // the box progress is typed in: only for those who record progress, who
  // cannot hide it but place it where they want (plan 070)
  {
    key: "entry",
    label: "Current progress",
    menuLabel: "Current progress (the box you type in)",
    width: 230,
    sort: "poc_current",
  },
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

/** The column with the box progress is typed in. */
export const ENTRY_COLUMN: CaseColumnKey = "entry";

/**
 * Puts the progress box where it belongs for this person. Someone who records
 * progress always has it: last unless they moved it, and never first (the
 * first column is the one that opens the case). Anyone else never has it.
 */
export function placeEntry(keys: CaseColumnKey[], records: boolean): CaseColumnKey[] {
  const rest = keys.filter((k) => k !== ENTRY_COLUMN);
  if (!records) return rest.length > 0 ? rest : STANDARD_COLUMNS;
  const at = keys.indexOf(ENTRY_COLUMN);
  if (rest.length === 0) return [...STANDARD_COLUMNS, ENTRY_COLUMN];
  if (at < 0) return [...rest, ENTRY_COLUMN];
  const place = Math.max(1, at);
  return [...rest.slice(0, place), ENTRY_COLUMN, ...rest.slice(place)];
}

/** What is kept of a choice: a box left in the last place is the usual place, not a choice. */
export function columnsToKeep(keys: CaseColumnKey[]): CaseColumnKey[] {
  return keys[keys.length - 1] === ENTRY_COLUMN ? keys.slice(0, -1) : keys;
}

/**
 * A project manager's three figures of the month stand at the end of the row.
 * While the box is in its usual last place they come before it, as always.
 */
export function splitForWork(keys: CaseColumnKey[]): {
  before: CaseColumnKey[];
  after: CaseColumnKey[];
} {
  return keys[keys.length - 1] === ENTRY_COLUMN
    ? { before: keys.slice(0, -1), after: [ENTRY_COLUMN] }
    : { before: keys, after: [] };
}

export function columnByKey(key: CaseColumnKey): CaseColumn {
  return CASE_COLUMNS.find((c) => c.key === key) as CaseColumn;
}

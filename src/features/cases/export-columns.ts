/**
 * What the cases list can export, a column each. Pure: the browser builds the
 * workbook from the rows the server returns, and the unit test reads the same
 * list. Margin and dry cost are not here: the list never holds them.
 */
import { formatDate } from "@/lib/format";
import { SCHEDULE_INDEX_LABELS, STATUS_LABELS, STREAM_LABELS, latestNote } from "./labels";
import type { CaseListRow } from "./queries";

type Cell = string | number | null;

export type ExportColumn = {
  key: string;
  label: string;
  /** Width in characters in the workbook. */
  width: number;
  value: (c: CaseListRow) => Cell;
};

const percent = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : Math.round(Number(value) * 1000) / 10;
const money = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : Math.round(Number(value));
const day = (value: string | null | undefined): Cell => (value ? formatDate(value) : null);

export const EXPORT_COLUMNS: ExportColumn[] = [
  { key: "unit", label: "Unit", width: 14, value: (c) => c.unit_code },
  { key: "case_ref", label: "Case", width: 14, value: (c) => c.case_ref },
  {
    key: "stream",
    label: "Stream",
    width: 16,
    value: (c) => (c.stream ? STREAM_LABELS[c.stream] : null),
  },
  { key: "quotation", label: "Quotation", width: 12, value: (c) => c.quotation_id },
  { key: "invoice", label: "Invoice", width: 12, value: (c) => c.invoice_id },
  { key: "client", label: "Client", width: 26, value: (c) => c.client_name },
  { key: "zone", label: "Zone", width: 16, value: (c) => c.zone ?? c.sector },
  { key: "scope", label: "Scope", width: 26, value: (c) => c.scope_of_work ?? c.service },
  {
    key: "status",
    label: "Status",
    width: 14,
    value: (c) => (c.status ? STATUS_LABELS[c.status] : null),
  },
  {
    key: "schedule",
    label: "Schedule",
    width: 18,
    value: (c) =>
      c.schedule_status ? (SCHEDULE_INDEX_LABELS[c.schedule_status] ?? c.schedule_status) : null,
  },
  {
    key: "delayed_days",
    label: "Delayed days",
    width: 12,
    value: (c) => (c.delayed_days === null ? null : Math.round(Number(c.delayed_days))),
  },
  { key: "pm", label: "PM", width: 22, value: (c) => c.pm_names },
  { key: "contractor", label: "Contractor", width: 26, value: (c) => c.contractor },
  { key: "progress", label: "Progress %", width: 11, value: (c) => percent(c.poc_current) },
  {
    key: "progress_week",
    label: "Progress updated (week of)",
    width: 16,
    value: (c) => day(c.poc_week_start),
  },
  { key: "paid_on", label: "Invoice paid on", width: 14, value: (c) => day(c.invoice_paid_on) },
  { key: "invoice_date", label: "Invoiced", width: 14, value: (c) => day(c.invoice_date) },
  {
    key: "amount",
    label: "Invoice amount (EGP before VAT)",
    width: 18,
    value: (c) => money(c.amount_before_vat_egp),
  },
  { key: "backlog", label: "Backlog (EGP)", width: 16, value: (c) => money(c.backlog_egp) },
  { key: "max_planned", label: "Max planned", width: 14, value: (c) => day(c.max_planned) },
  { key: "actual_finish", label: "Actual finish", width: 14, value: (c) => day(c.actual_finish) },
  {
    key: "max_contractual",
    label: "Max contractual",
    width: 14,
    value: (c) => day(c.max_contractual),
  },
  {
    key: "contractual_days",
    label: "Contractual days",
    width: 16,
    value: (c) => c.contractual_duration_days,
  },
  { key: "note", label: "Latest note", width: 60, value: (c) => latestNote(c.notes) },
  { key: "notes", label: "All notes", width: 80, value: (c) => c.notes },
  { key: "hold_reason", label: "Hold reason", width: 30, value: (c) => c.hold_reason },
  { key: "action_required", label: "Action required", width: 30, value: (c) => c.action_required },
];

/** What a first export offers ticked: the list for a review meeting. */
export const EXPORT_STANDARD = [
  "unit",
  "quotation",
  "scope",
  "status",
  "schedule",
  "pm",
  "contractor",
  "progress",
  "max_contractual",
  "note",
];

/** The chosen columns in the catalogue's order; nothing usable means the standard ones. */
export function pickExportColumns(keys: readonly string[]): ExportColumn[] {
  const picked = EXPORT_COLUMNS.filter((c) => keys.includes(c.key));
  return picked.length > 0 ? picked : EXPORT_COLUMNS.filter((c) => EXPORT_STANDARD.includes(c.key));
}

/** The sheet as rows of cells: the headings, then a row a case. */
export function exportGrid(rows: CaseListRow[], columns: ExportColumn[]): Cell[][] {
  return [columns.map((c) => c.label), ...rows.map((row) => columns.map((c) => c.value(row)))];
}

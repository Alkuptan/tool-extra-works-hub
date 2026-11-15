import { z } from "zod";
import { SCHEDULE_INDEX_LABELS, STATUS_ORDER } from "./labels";

/** Every column All cases can show (kept in step with columns.ts by a unit test). */
export const COLUMN_KEYS = [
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
  "case_ref",
  "client",
  "zone",
  "schedule",
  "delayed_days",
  "max_planned",
  "backlog",
  "invoice_date",
] as const;

/** A person's own columns for All cases: at least one, each once. */
export const saveColumnsSchema = z.object({
  columns: z
    .array(z.enum(COLUMN_KEYS))
    .min(1, "Keep at least one column.")
    .max(COLUMN_KEYS.length)
    .refine((keys) => new Set(keys).size === keys.length, "A column can be shown once."),
});

const caseStatus = z.enum(STATUS_ORDER as [string, ...string[]]);

export const recordPocSchema = z.object({
  caseId: z.guid(),
  // typed as a percent (0–100), stored as a fraction
  percent: z.coerce
    .number({ message: "Enter a number." })
    .min(0, "Progress cannot be below 0%.")
    .max(100, "Progress cannot be above 100%."),
  reason: z.string().trim().max(500).optional(),
});

export const pmUpdateCaseSchema = z.object({
  caseId: z.guid(),
  status: caseStatus,
  notes: z.string().trim().max(5000).optional(),
  holdReason: z.string().trim().max(1000).optional(),
  actionRequired: z.string().trim().max(1000).optional(),
});

/** Fields an admin may change, one at a time, with a note. */
export const ADMIN_FIELDS = {
  stream: { label: "Stream", kind: "stream" },
  category: { label: "Category", kind: "category" },
  fee_type: { label: "Fee type", kind: "fee_type" },
  record_class: { label: "Record class", kind: "record_class" },
  status: { label: "Status", kind: "status" },
  scope_of_work: { label: "Scope of work", kind: "text" },
  zone: { label: "Zone", kind: "text" },
  client_email: { label: "Client email", kind: "text" },
  invoice_paid_on: { label: "Invoice paid on", kind: "date" },
  actual_start: { label: "Actual start", kind: "date" },
  actual_finish: { label: "Actual finish", kind: "date" },
  contractual_duration_days: { label: "Contractual duration (days)", kind: "number" },
  amount_before_vat_egp: { label: "Amount before VAT (EGP)", kind: "number" },
  total_incl_vat_egp: { label: "Total incl. VAT (EGP)", kind: "number" },
  agreement_subtotal_egp: { label: "Agreement value before tax (EGP)", kind: "number" },
  dry_cost_egp: { label: "Dry cost (EGP)", kind: "number" },
  planned_start_set: { label: "Planned start (set by hand)", kind: "date" },
  planned_finish_set: { label: "Planned finish (set by hand)", kind: "date" },
  bd_product_group: { label: "Before Delivery group", kind: "bd_group" },
  client_name: { label: "Client name", kind: "text" },
  unit_code: { label: "Unit", kind: "text" },
} as const;
export type AdminField = keyof typeof ADMIN_FIELDS;

export const adminUpdateFieldSchema = z.object({
  caseId: z.guid(),
  field: z.enum(Object.keys(ADMIN_FIELDS) as [AdminField, ...AdminField[]]),
  value: z.string().trim().max(2000),
  note: z.string().trim().min(3, "A note is required for this change.").max(1000),
});

export const assignCaseSchema = z.object({
  caseId: z.guid(),
  pmId: z.guid(),
  shared: z.boolean().default(false),
  note: z.string().trim().max(1000).optional(),
});

export const assignManySchema = z.object({
  caseIds: z.array(z.guid()).min(1, "Choose at least one case.").max(200),
  pmId: z.guid(),
  note: z.string().trim().max(1000).optional(),
});

export const bulkHandoverSchema = z.object({
  fromPmId: z.guid(),
  toPmId: z.guid(),
  note: z.string().trim().min(3, "A handover note is required.").max(1000),
});

const SCHEDULE_INDEXES = Object.keys(SCHEDULE_INDEX_LABELS) as [string, ...string[]];

/** Columns of All cases that sort on the server. Default: newest invoice first. */
export const SORT_KEYS = [
  "invoice_date",
  "invoice_paid_on",
  "status",
  "schedule_status",
  "delayed_days",
  "max_planned",
  "max_contractual",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Statuses offered on All cases: the list holds works cases, so no "Fees". */
export const LIST_STATUSES = [
  "unassigned",
  "not_started",
  "in_progress",
  "completed",
  "hold",
  "cancelled",
  "void",
] as const;

/** URL filters of the All cases list. Unknown values are dropped, never trusted. */
export const caseFiltersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  stream: z.enum(["after_delivery", "before_delivery"]).optional(),
  status: z.enum(LIST_STATUSES).optional(),
  pm: z.guid().optional(),
  // invoice date range, inclusive
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sched: z.enum(SCHEDULE_INDEXES).optional(),
  sort: z.enum(SORT_KEYS).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});
export type CaseFilters = z.infer<typeof caseFiltersSchema>;

export const PAGE_SIZE = 25;

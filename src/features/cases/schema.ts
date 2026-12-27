import { z } from "zod";
import { readPick } from "@/lib/picks";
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
  "note",
  "case_ref",
  "actual_finish",
  "client",
  "zone",
  "schedule",
  "delayed_days",
  "max_planned",
  "backlog",
  "invoice_date",
  "contractual_days",
  "entry",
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
  /** Typed in a row of the cases list: the list is not drawn again for each save (plan 056). */
  fromList: z.boolean().optional(),
  /** A second try after an answer that never arrived: do not record the figure twice. */
  again: z.boolean().optional(),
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
  duration_days: { label: "Planned duration (days)", kind: "number" },
  quotation_id: { label: "Quotation number", kind: "number" },
  invoice_date: { label: "Invoice date", kind: "date" },
  amount_before_vat_egp: { label: "Amount before VAT (EGP)", kind: "number" },
  total_incl_vat_egp: { label: "Total incl. VAT (EGP)", kind: "number" },
  agreement_subtotal_egp: { label: "Agreement value before tax (EGP)", kind: "number" },
  dry_cost_egp: { label: "Dry cost (EGP)", kind: "number" },
  planned_start_set: { label: "Planned start (set by hand)", kind: "date" },
  planned_finish_set: { label: "Planned finish (set by hand)", kind: "date" },
  contract_finish_set: { label: "Contract finish (set by hand)", kind: "date" },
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

const optionalText = (max: number) => z.string().trim().max(max).optional();
const optionalDate = z.union([z.iso.date(), z.literal("")]).optional();
const optionalDays = z
  .union([z.coerce.number().int().min(1, "Days must be above zero.").max(5000), z.literal("")])
  .optional();

/** A case an admin adds by hand (0025 admin_create_case). */
export const createCaseSchema = z
  .object({
    financeSystem: z.enum(["GS", "RE"], { message: "Choose the finance system." }),
    // blank = not invoiced in iGouna yet: the case gets a placeholder number
    invoiceId: z.union([z.coerce.number().int().min(1).max(899_999_999), z.literal("")]).optional(),
    quotationId: z.union([z.coerce.number().int().min(1), z.literal("")]).optional(),
    unitCode: z.string().trim().min(1, "A case needs a unit.").max(60),
    category: z.enum(["works", "fees"]),
    feeType: z.string().trim().max(40).optional(),
    stream: z.union([z.enum(["after_delivery", "before_delivery"]), z.literal("")]).optional(),
    scopeOfWork: optionalText(200),
    zone: optionalText(120),
    clientName: optionalText(200),
    clientEmail: z.union([z.email("That is not an email address."), z.literal("")]).optional(),
    invoiceDate: optionalDate,
    invoicePaidOn: optionalDate,
    amountBeforeVat: z.coerce
      .number({ message: "Enter the invoice amount before VAT." })
      .min(0, "The amount cannot be negative."),
    totalInclVat: z.union([z.coerce.number().min(0), z.literal("")]).optional(),
    contractualDurationDays: optionalDays,
    durationDays: optionalDays,
    notes: optionalText(5000),
    note: z.string().trim().min(3, "Say why this case is added by hand.").max(1000),
  })
  .refine((v) => v.category === "fees" || Boolean(v.stream), {
    message: "Choose After Delivery or Before Delivery.",
    path: ["stream"],
  });
export type CreateCaseInput = z.infer<typeof createCaseSchema>;

/** Fields the bulk-edit grid of All cases can change (a subset of ADMIN_FIELDS). */
export const BULK_FIELDS = [
  "stream",
  "invoice_paid_on",
  "amount_before_vat_egp",
  "scope_of_work",
  "status",
  "contractual_duration_days",
  "duration_days",
] as const;
export type BulkField = (typeof BULK_FIELDS)[number];

/** A new case typed as a row of the grid. */
const bulkNewCaseSchema = z.object({
  financeSystem: z.enum(["GS", "RE"]),
  unitCode: z.string().trim().min(1, "A new case needs a unit.").max(60),
  stream: z.enum(["after_delivery", "before_delivery"], {
    message: "Choose After or Before Delivery for each new case.",
  }),
  quotationId: z.union([z.coerce.number().int().min(1), z.literal("")]).optional(),
  invoicePaidOn: optionalDate,
  amountBeforeVat: z.coerce
    .number({ message: "Enter the invoice amount of each new case." })
    .min(0, "An amount cannot be negative."),
  scopeOfWork: optionalText(200),
  contractualDurationDays: optionalDays,
  durationDays: optionalDays,
  pmId: z.union([z.guid(), z.literal("")]).optional(),
});

/** One save of the bulk-edit grid: all of it is applied, or none. */
export const bulkSaveSchema = z
  .object({
    changes: z
      .array(
        z.object({
          caseId: z.guid(),
          field: z.enum(BULK_FIELDS),
          value: z.string().trim().max(2000),
        }),
      )
      .max(1000),
    // an empty pmId takes the case away from its PM
    assignments: z
      .array(z.object({ caseId: z.guid(), pmId: z.union([z.guid(), z.literal("")]) }))
      .max(500),
    newCases: z.array(bulkNewCaseSchema).max(100),
    note: z.string().trim().min(3, "A note is required for these changes.").max(1000),
  })
  .refine((v) => v.changes.length + v.assignments.length + v.newCases.length > 0, {
    message: "Nothing to save.",
  });
export type BulkSaveInput = z.infer<typeof bulkSaveSchema>;

/** The longest duration taken: ten years of days. */
export const DURATION_MOST_DAYS = 3650;

/**
 * Contractual durations for a list of quotations (admin, plan 049 step 3):
 * checked first (`apply: false` changes nothing), then applied under one note.
 */
export const durationListSchema = z.object({
  lines: z
    .array(
      z.object({
        quotationId: z.number().int().min(1),
        days: z.number().int().min(1).max(DURATION_MOST_DAYS),
      }),
    )
    .min(1, "Paste at least one quotation number.")
    .max(500, "At most 500 quotations at a time."),
  note: z.string().trim().max(1000),
  apply: z.boolean(),
});

/**
 * Reads a pasted list: one quotation a line, with its days after it (two
 * columns copied from Excel, or "12345, 90") or without (then `defaultDays`).
 * A line that cannot be read is reported, never guessed.
 */
export function readDurationList(
  text: string,
  defaultDays: number | null,
): { lines: { quotationId: number; days: number }[]; problems: string[] } {
  const byQuotation = new Map<number, number>();
  const problems: string[] = [];
  const rows = text.split(/\r?\n/).map((row) => row.trim());
  rows.forEach((row, index) => {
    if (!row) return;
    const parts = row.split(/[\t,;]+|\s{1,}/).filter(Boolean);
    const quotation = Number(parts[0]);
    if (!/^\d+$/.test(parts[0] ?? "") || quotation < 1) {
      // a heading row on top ("Quotation  Days") is passed over quietly
      if (index > 0 || /\d/.test(parts[0] ?? "")) problems.push(`"${row}": not a quotation number`);
      return;
    }
    const own = parts[1];
    const days = own === undefined ? defaultDays : /^\d+$/.test(own) ? Number(own) : Number.NaN;
    if (days === null) {
      problems.push(`${quotation}: no days on its line and no days for all`);
    } else if (!Number.isInteger(days) || days < 1 || days > DURATION_MOST_DAYS) {
      problems.push(`${quotation}: "${own ?? defaultDays}" is not a number of days`);
    } else if (byQuotation.has(quotation) && byQuotation.get(quotation) !== days) {
      problems.push(`${quotation}: listed twice with different days`);
    } else {
      byQuotation.set(quotation, days);
    }
  });
  return {
    lines: [...byQuotation].map(([quotationId, days]) => ({ quotationId, days })),
    problems,
  };
}

/** Rows per page of the bulk-edit grid. */
export const BULK_PAGE_SIZE = 100;

export const assignCaseSchema = z.object({
  caseId: z.guid(),
  pmId: z.guid(),
  shared: z.boolean().default(false),
  note: z.string().trim().max(1000).optional(),
});

export const unassignCaseSchema = z.object({
  caseId: z.guid(),
  note: z.string().trim().min(3, "Say why the case is unassigned.").max(1000),
});

const SCHEDULE_INDEXES = Object.keys(SCHEDULE_INDEX_LABELS) as [string, ...string[]];

/**
 * What All cases sorts by on the server, named as the database names it:
 * every column of the list has one (plan 049, step 2). Default: newest
 * invoice first.
 */
export const SORT_KEYS = [
  "invoice_date",
  "actual_finish",
  "invoice_paid_on",
  "status",
  "schedule_status",
  "delayed_days",
  "max_planned",
  "max_contractual",
  "unit_code",
  "stream",
  "quotation_id",
  "amount_before_vat_egp",
  "scope_of_work",
  "pm_names",
  "contractor",
  "poc_current",
  "notes",
  "case_ref",
  "client_name",
  "zone",
  "backlog_egp",
  "contractual_duration_days",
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

/**
 * A filter that takes several values (`picks.ts`): the text is kept as the
 * address carries it, and refused whole when one of its values is not known.
 */
const pickOf = (value: z.ZodType) =>
  z
    .string()
    .trim()
    .max(6000)
    .refine((text) => {
      const pick = readPick(text);
      return pick !== null && pick.values.every((one) => value.safeParse(one).success);
    })
    .optional();

/** URL filters of the All cases list. Unknown values are dropped, never trusted. */
export const caseFiltersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  stream: z.enum(["after_delivery", "before_delivery"]).optional(),
  // "open" = everything still running (unassigned, not started, in progress, hold)
  // several at once, or all but some (plan 088)
  status: pickOf(z.enum([...LIST_STATUSES, "open"])),
  // PMs, with "none" for the cases nobody holds
  pm: pickOf(z.union([z.guid(), z.literal("none")])),
  // invoice date range, inclusive
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  // "late" = behind schedule or delayed, together: no button since plan 049,
  // kept so an address saved before still opens
  sched: pickOf(z.enum([...SCHEDULE_INDEXES, "late"])),
  // the case's main contractor, by name; "none" = no contractor
  contractor: pickOf(z.string().min(1).max(200)),
  // the case's zone (the project), capitals not minded; "none" = no zone
  // (plan 066). Letters, digits, spaces and plain marks only: it goes into a
  // pattern match
  zone: pickOf(
    z
      .string()
      .min(1)
      .max(100)
      .regex(/^[\p{L}\p{N} .&'/+-]+$/u),
  ),
  // legacy cases: shown with the rest (default), left out, or on their own
  legacy: z.enum(["hide", "only"]).optional(),
  sort: z.enum(SORT_KEYS).optional(),
  // "blank": the cases with nothing in the sorted column first, then A to Z
  // (the third click on a heading, plan 065)
  dir: z.enum(["asc", "desc", "blank"]).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});
export type CaseFilters = z.infer<typeof caseFiltersSchema>;

/** Schedules that mean "late": the list then opens on the most delayed first. */
export const LATE_SCHEDULES = ["behind", "delayed"] as const;

/**
 * Schedules only a running case can have: a held, completed or cancelled case
 * carries its own status as its schedule (`schedule_index`, `bd_status`). A
 * filter on one of these therefore looks at the running cases alone, a few
 * hundred instead of every case (plan 046).
 */
export const RUNNING_SCHEDULES = [
  "late",
  "behind",
  "delayed",
  "on_schedule",
  "ahead",
  "not_due",
  "on_track",
  "at_risk",
] as const;
export const RUNNING_STATUSES = ["unassigned", "not_started", "in_progress"] as const;

/** A note added to a case from the cases list. */
export const addCaseNoteSchema = z.object({
  caseId: z.guid(),
  note: z.string().trim().min(2, "Type the note first.").max(1000),
});

/** The filters of an export: the list's own, as the address carries them. */
export const exportCasesSchema = caseFiltersSchema.omit({ page: true });

/** The cases one request of the export hands over; the browser asks until it has them all. */
export const EXPORT_PART = 500;
export const exportPartSchema = exportCasesSchema.extend({
  offset: z.number().int().min(0).max(1_000_000).default(0),
});

export const PAGE_SIZE = 25;

/**
 * The cases list on screen: the first screenful is small (the rows are the
 * slowest read of the page, plan 043), each step down the list adds LIST_STEP
 * rows, and the list stops at LIST_MOST.
 */
export const LIST_FIRST = 25;
export const LIST_STEP = 50;
export const LIST_MOST = 500;

/** The next rows of the list: the list's own filters, and where to start. */
export const moreCasesSchema = exportCasesSchema.extend({
  offset: z.number().int().min(1).max(LIST_MOST),
  size: z.number().int().min(1).max(LIST_MOST),
});

/** An admin tags a case as legacy, or removes the tag, with a note. */
export const setLegacySchema = z.object({
  caseId: z.guid(),
  legacy: z.boolean(),
  note: z.string().trim().min(3, "Say why in a few words (at least 3 letters).").max(500),
});

/**
 * The legacy rule: a closed case is legacy when it finished before the first
 * date, or has no finish date and was paid before the second.
 */
export const legacyRuleSchema = z
  .object({
    finishedBefore: z.iso.date('Choose the "finished before" date.'),
    paidBefore: z.iso.date('Choose the "paid before" date.'),
    note: z.string().trim().min(3, "Say why in a few words (at least 3 letters).").max(500),
  })
  .refine((v) => v.paidBefore <= v.finishedBefore, {
    message: '"Paid before" cannot be later than "finished before".',
    path: ["paidBefore"],
  });

/**
 * Sequence of works (plan 032): this case's dates follow another case of the
 * same unit. The four ways one can follow the other, in planning terms.
 */
export const CASE_LINK_RELATIONS = ["FS", "SS", "FF", "SF"] as const;
export type CaseLinkRelation = (typeof CASE_LINK_RELATIONS)[number];
export const CASE_LINK_LABELS: Record<CaseLinkRelation, string> = {
  FS: "Finish to start: starts when the other finishes",
  SS: "Start to start: starts when the other starts",
  FF: "Finish to finish: finishes when the other finishes",
  SF: "Start to finish: finishes when the other starts",
};
export const CASE_LINK_SHORT: Record<CaseLinkRelation, string> = {
  FS: "finish to start",
  SS: "start to start",
  FF: "finish to finish",
  SF: "start to finish",
};

export const setCaseLinkSchema = z.object({
  caseId: z.guid(),
  predecessorId: z.guid("Choose the case this one follows."),
  relation: z.enum(CASE_LINK_RELATIONS, "Choose how the two cases follow each other."),
  lagDays: z
    .number("Give the gap as a number of days.")
    .int("Give the gap in whole days.")
    .min(-365, "The gap can be 365 days earlier at most.")
    .max(730, "The gap can be 730 days at most."),
  note: z.string().trim().min(3, "Say why in a few words (at least 3 letters).").max(500),
});

export const removeCaseLinkSchema = z.object({ caseId: z.guid() });

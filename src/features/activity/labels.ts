import { STATUS_LABELS, STREAM_LABELS } from "@/features/cases/labels";
import type { ActivityKind } from "./schema";

export const KIND_LABELS: Record<ActivityKind, string> = {
  change: "Field changed",
  setting: "Setting changed",
  progress: "Progress entered",
  assignment: "Case assigned",
  request: "Request",
  import: "File brought in",
  email: "Client email",
  update: "Update logged",
  newsletter: "Newsletter sent",
};

/** Where a change was made, in the words of the menu. */
export const AREA_LABELS: Record<string, string> = {
  cases: "Case",
  case_financials: "Case",
  units: "Unit",
  case_log: "Update",
  teams: "Team",
  app_settings: "Setting",
  monthly_finance: "Monthly figures",
  monthly_sales_targets: "Sales target",
  monthly_gross_profit: "Gross profit",
  mail_settings: "Newsletter email",
  schedule_templates: "Timeline template",
  email_templates: "Email template",
  project_managers: "Project manager",
  profiles: "User",
  holidays: "Holiday",
  case_targets: "PM target",
  contractor_targets: "Contractor target",
  import_batches: "iGouna report",
  unit_imports: "Unit source file",
  finance_uploads: "Finance file",
  poc_updates: "Case",
  assignments: "Case",
  case_requests: "Case",
  client_emails: "Unit",
  edition_units: "Unit",
};

const FIELD_LABELS: Record<string, string> = {
  "(added)": "added",
  "(removed)": "removed",
  created: "case added by hand",
  pm: "PM",
  is_legacy: "legacy tag",
  sequence_of_works: "sequence of works",
  is_legacy_unit: "legacy unit",
  unit_added: "unit added",
  legacy_finished_before: "legacy: finished before",
  legacy_paid_before: "legacy: no finish date, paid before",
  poc: "progress",
  dry_cost_egp: "dry cost",
  amount_before_vat_egp: "invoice amount",
  total_incl_vat_egp: "total incl. VAT",
  agreement_subtotal_egp: "agreement subtotal",
  agreement_total_egp: "agreement total",
  quotation_id: "quotation",
  duration_days: "duration (days)",
  contractual_duration_days: "contractual duration (days)",
  scope_of_work: "scope",
  ew_expected_finish: "expected finish",
  planned_start_set: "planned start",
  planned_finish_set: "planned finish",
  contract_finish_set: "contract finish",
  bd_product_group: "product group",
  email_cc: "CC on every email",
  full_copy_last: "full copy downloaded",
  override_pct: "target set by hand",
  value: "value",
  assigned: "given to",
  assigned_previous: "given to (since taken back)",
  assigned_shared: "shared with",
  assigned_support: "support from",
};

/** A field's name for a person: the known ones, otherwise the column name without underscores. */
export function fieldLabel(field: string | null): string {
  if (!field) return "";
  return FIELD_LABELS[field] ?? field.replaceAll("_", " ");
}

/** "old → new" for a change; only the one side that exists for something added or removed. */
export function moveLabel(field: string | null, oldValue: string | null, newValue: string | null) {
  if (oldValue === null && newValue === null) return "";
  if (field === "(removed)") return valueLabel(field, oldValue);
  if (oldValue === null && (field === "(added)" || field === "created")) {
    return valueLabel(field, newValue);
  }
  return `${valueLabel(field, oldValue)} → ${valueLabel(field, newValue)}`;
}

const PERCENT_FIELDS = new Set(["poc", "override_pct"]);

/** A recorded value as the screens show it. */
export function valueLabel(field: string | null, value: string | null): string {
  if (value === null || value === "") return "empty";
  if (field && PERCENT_FIELDS.has(field) && !Number.isNaN(Number(value))) {
    return `${Math.round(Number(value) * 1000) / 10}%`;
  }
  if (field === "status" && value in STATUS_LABELS) {
    return STATUS_LABELS[value as keyof typeof STATUS_LABELS];
  }
  if (field === "stream" && value in STREAM_LABELS) {
    return STREAM_LABELS[value as keyof typeof STREAM_LABELS];
  }
  return value.length > 140 ? `${value.slice(0, 140)}…` : value;
}

// The case page's History tab decides which entries get a Revert button
// without asking the database for each one. The database has the final say
// (`change_is_revertable` in 0030); this only avoids offering a button that
// would always be refused.
const NOT_REVERTABLE_FIELDS = new Set(["created", "pm", "category", "fee_type"]);

export function looksRevertable(
  change: {
    id: string;
    table_name: string;
    field: string;
    old_value: string | null;
    new_value: string | null;
  },
  revertedIds: ReadonlySet<string>,
): boolean {
  if (revertedIds.has(change.id)) return false;
  if (!["cases", "case_financials"].includes(change.table_name)) return false;
  if (NOT_REVERTABLE_FIELDS.has(change.field)) return false;
  if (change.old_value === change.new_value) return false;
  if (change.field === "status") {
    const moved = [change.old_value, change.new_value];
    if (moved.includes("hold") || moved.includes("fees")) return false;
  }
  return true;
}

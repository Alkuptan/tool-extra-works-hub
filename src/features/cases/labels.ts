import type { Enums } from "@/lib/supabase/database.types";

export type CaseStatus = Enums<"case_status">;
export type Stream = Enums<"ew_stream">;
export type Category = Enums<"case_category">;
export type FeeType = Enums<"fee_type">;
export type RecordClass = Enums<"record_class">;
export type AssignmentType = Enums<"assignment_type">;

export const FINANCE_SYSTEM_LABELS: Record<string, string> = {
  GS: "Gouna Services",
  RE: "OD Real Estate",
};

export const STATUS_LABELS: Record<CaseStatus, string> = {
  unassigned: "Unassigned",
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  hold: "Hold",
  cancelled: "Cancelled",
  void: "VOID",
  fees: "Fees",
};
export const STATUS_ORDER = Object.keys(STATUS_LABELS) as CaseStatus[];

/** Statuses a project manager may set on their own case. */
// Completed is reached by marking the handover email sent (0015), not set here.
export const PM_STATUSES: CaseStatus[] = ["not_started", "in_progress"];

/** A case that still needs work or a decision. */
export const OPEN_STATUSES: CaseStatus[] = ["unassigned", "not_started", "in_progress", "hold"];

export const STREAM_LABELS: Record<Stream, string> = {
  after_delivery: "After Delivery",
  before_delivery: "Before Delivery",
};

export const CATEGORY_LABELS: Record<Category, string> = { works: "Works", fees: "Fees" };

export const FEE_TYPE_LABELS: Record<FeeType, string> = {
  admin: "Admin",
  design: "Design",
  land_utilization: "Land utilization",
  storage: "Storage",
  violation: "Violation",
  other: "Other",
};

export const RECORD_CLASS_LABELS: Record<RecordClass, string> = {
  active: "Active",
  historic: "Historic",
  backlog: "Backlog",
};

/** The workbook's schedule indexes (columns T and U), computed by the database. */
export const SCHEDULE_INDEX_LABELS: Record<string, string> = {
  on_schedule: "On schedule",
  ahead: "Ahead of schedule",
  behind: "Behind schedule",
  delayed: "Delayed",
  hold: "Hold",
  completed: "Completed",
  cancelled: "Cancelled",
  // Before Delivery status (0011)
  not_due: "Not due",
  on_track: "On track",
  at_risk: "At risk for handover",
};

/** Before Delivery product groups: which window a case gets (0011). */
export const BD_GROUP_LABELS: Record<string, string> = {
  built_form: "Built form and modifications (15 months)",
  pool_landscape: "Pools, landscape and outdoor (6 months)",
};

export const ASSIGNMENT_TYPE_LABELS: Record<AssignmentType, string> = {
  current: "Current",
  previous: "Previous (handed over)",
  shared: "Shared",
};

/** Locked-PM rule: warn before reassigning a finished or well-advanced case. */
export function isPmLocked(status: CaseStatus, poc: number | null): boolean {
  return status === "completed" || status === "cancelled" || (poc ?? 0) > 0.5;
}

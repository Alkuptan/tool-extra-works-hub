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

/**
 * How a case stands against its schedule, as a colour (owner, 2026-11-15):
 * blue ahead, cyan on schedule, orange behind, red delayed, black hold and
 * cancelled, green completed.
 */
export const SCHEDULE_TONES: Record<string, string> = {
  ahead: "border-transparent bg-blue-600 text-white",
  on_schedule: "border-transparent bg-cyan-400 text-black",
  on_track: "border-transparent bg-cyan-400 text-black",
  behind: "border-transparent bg-orange-500 text-white",
  delayed: "border-transparent bg-red-600 text-white",
  at_risk: "border-transparent bg-red-600 text-white",
  hold: "border-transparent bg-black text-white",
  cancelled: "border-transparent bg-black text-white",
  void: "border-transparent bg-black text-white",
  completed: "border-transparent bg-green-600 text-white",
};

/** The short word shown beside a running case's status. */
export const SCHEDULE_SHORT: Record<string, string> = {
  ahead: "Ahead",
  on_schedule: "On schedule",
  on_track: "On track",
  behind: "Behind",
  delayed: "Delayed",
  at_risk: "At risk",
  not_due: "Not due",
};

/**
 * The colour and wording of a case's status badge. A finished or stopped case
 * takes its colour from the status; a running one from its schedule.
 */
export function statusTone(
  status: CaseStatus,
  schedule: string | null | undefined,
): { tone: string | null; label: string } {
  const label = STATUS_LABELS[status];
  if (status in SCHEDULE_TONES) return { tone: SCHEDULE_TONES[status], label };
  if (
    (status === "in_progress" || status === "not_started") &&
    schedule &&
    SCHEDULE_SHORT[schedule]
  ) {
    return {
      tone: SCHEDULE_TONES[schedule] ?? null,
      label: `${label} · ${SCHEDULE_SHORT[schedule]}`,
    };
  }
  return { tone: null, label };
}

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

/** The first line of a case's notes: notes added from the list go on top. */
export function latestNote(notes: string | null | undefined): string | null {
  const line = (notes ?? "").split("\n").find((l) => l.trim() !== "");
  return line ? line.trim() : null;
}

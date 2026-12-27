import "server-only";
import { PICK_NONE, readPick, type Picked } from "@/lib/picks";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";
import type { Tables } from "@/lib/supabase/database.types";
import { OPEN_STATUSES } from "./labels";
import {
  LATE_SCHEDULES,
  PAGE_SIZE,
  RUNNING_SCHEDULES,
  RUNNING_STATUSES,
  type CaseFilters,
  type CaseLinkRelation,
} from "./schema";
import { NEW_CASE_DAYS, NEW_CASE_MOST, type NewCase } from "./new-cases";

export type CaseOverview = Tables<"case_overview">;
export type Agreement = Tables<"agreements"> & {
  /** The contractor's invoiced progress, newest first (contractor targets, 0018). */
  agreement_progress: Pick<
    Tables<"agreement_progress">,
    "poc" | "invoice_no" | "invoice_date" | "entered_at" | "note"
  >[];
};
export type PocUpdate = Tables<"poc_updates"> & {
  entered_by_profile: Pick<Tables<"profiles">, "full_name"> | null;
};
export type AssignmentWithPm = Tables<"assignments"> & {
  project_manager: Pick<Tables<"project_managers">, "id" | "name" | "is_active"> | null;
};
export type ChangeEntry = Tables<"change_log"> & {
  changed_by_profile: Pick<Tables<"profiles">, "full_name"> | null;
};
export type CaseMargin = Tables<"case_margins">;

const LIST_COLUMNS =
  "id, case_ref, finance_system, invoice_id, quotation_id, unit_code, client_name, sector, zone, service, scope_of_work, " +
  "stream, category, fee_type, record_class, status, invoice_date, invoice_paid_on, amount_before_vat_egp, agreement_value_egp, " +
  "contractor, contractual_duration_days, duration_days, poc_current, poc_previous, poc_week_start, poc_entered_at, backlog_egp, pm_names, pm_ids, " +
  "value_changed_flag, hold_reason, action_required, contractual_index, project_index, delayed_days, " +
  "schedule_status, bd_status, " +
  "max_planned, max_contractual, actual_finish, is_legacy, notes";
export type CaseListRow = Pick<
  CaseOverview,
  | "id"
  | "case_ref"
  | "finance_system"
  | "invoice_id"
  | "quotation_id"
  | "unit_code"
  | "client_name"
  | "sector"
  | "zone"
  | "service"
  | "scope_of_work"
  | "stream"
  | "category"
  | "fee_type"
  | "is_legacy"
  | "record_class"
  | "status"
  | "invoice_date"
  | "invoice_paid_on"
  | "amount_before_vat_egp"
  | "agreement_value_egp"
  | "contractor"
  | "contractual_duration_days"
  | "duration_days"
  | "poc_current"
  | "poc_previous"
  | "poc_week_start"
  | "poc_entered_at"
  | "backlog_egp"
  | "pm_names"
  | "pm_ids"
  | "value_changed_flag"
  | "hold_reason"
  | "action_required"
  | "contractual_index"
  | "schedule_status"
  | "bd_status"
  | "project_index"
  | "delayed_days"
  | "max_planned"
  | "max_contractual"
  | "actual_finish"
  | "notes"
>;

/** Sorts and filters that are plain case fields: the page can be picked from `cases` first. */
const PLAIN_SORTS = new Set([
  "invoice_date",
  "actual_finish",
  "invoice_paid_on",
  "status",
  // what the case itself holds: sorted without working any schedule out
  "unit_code",
  "stream",
  "quotation_id",
  "amount_before_vat_egp",
  "scope_of_work",
  "notes",
  "case_ref",
  "zone",
  "contractual_duration_days",
]);

type Filterable = {
  eq: (column: string, value: string | boolean) => Filterable;
  neq: (column: string, value: string) => Filterable;
  gte: (column: string, value: string) => Filterable;
  lte: (column: string, value: string) => Filterable;
  or: (filters: string) => Filterable;
  in: (column: string, values: readonly string[]) => Filterable;
  ilike: (column: string, pattern: string) => Filterable;
  is: (column: string, value: null) => Filterable;
  not: (column: string, operator: string, value: string) => Filterable;
};

/** A value inside one of the API's conditions: quoted, so a comma or a dot in a name is safe. */
const quoted = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * A tick list on a text column as one condition (plan 088): only these, or
 * all but these; `none` is the cases with nothing in the column. "All but"
 * keeps the empty ones unless `none` is among those left out.
 */
function pickCondition(column: string, pick: Picked, op: "eq" | "ilike"): string | null {
  const named = pick.values.filter((value) => value !== PICK_NONE);
  const none = named.length < pick.values.length;
  if (!pick.not) {
    const parts = named.map((value) => `${column}.${op}.${quoted(value)}`);
    if (none) parts.push(`${column}.is.null`);
    return parts.join(",");
  }
  const parts = named.map((value) => `${column}.not.${op}.${quoted(value)}`);
  if (none) return `and(${[...parts, `${column}.not.is.null`].join(",")})`;
  return parts.length === 0 ? null : `${column}.is.null,and(${parts.join(",")})`;
}

/** The values of a pick with its short names written out ("open", "late"). */
function spelled(pick: Picked, short: string, long: readonly string[]): string[] {
  return [...new Set(pick.values.flatMap((value) => (value === short ? [...long] : [value])))];
}

/** The filters that live on the case itself, applied to either source. */
function plainFilters<Q>(query: Q, filters: CaseFilters): Q {
  // All cases is the working list: works cases only, the historic invoices
  // left out. Fees and historic stay in the data, the case page and the dashboard.
  // "Only legacy" is the one view that also lists the historic invoices: they
  // are legacy too, and that view is where the old record is looked up.
  let q = (query as unknown as Filterable).eq("category", "works");
  if (filters.legacy === "only") q = q.eq("is_legacy", true);
  else {
    q = q.neq("record_class", "historic");
    if (filters.legacy === "hide") q = q.eq("is_legacy", false);
  }
  if (filters.stream) q = q.eq("stream", filters.stream);
  // a project: the case's zone, whatever its capitals (plan 066)
  const zone = readPick(filters.zone);
  const zoneIs = zone ? pickCondition("zone", zone, "ilike") : null;
  if (zoneIs) q = q.or(zoneIs);
  const status = readPick(filters.status);
  if (status) {
    const statuses = spelled(status, "open", OPEN_STATUSES);
    q = status.not ? q.not("status", "in", `(${statuses.join(",")})`) : q.in("status", statuses);
  }
  if (filters.from) q = q.gte("invoice_date", filters.from);
  if (filters.to) q = q.lte("invoice_date", filters.to);
  if (filters.q) {
    const text = filters.q.replace(/[^\p{L}\p{N} \-_/]/gu, "").trim();
    if (text) {
      const parts = [
        `case_ref.ilike.*${text}*`,
        `unit_code.ilike.*${text}*`,
        `client_name.ilike.*${text}*`,
      ];
      if (/^\d{1,15}$/.test(text)) {
        parts.push(`invoice_id.eq.${text}`, `quotation_id.eq.${text}`);
      }
      q = q.or(parts.join(","));
    }
  }
  return q as unknown as Q;
}

/**
 * Where a list reads the cases' worked-out figures from (plan 054). The
 * database first brings the caller's waiting cases up to date; if it can,
 * `case_saved` (two plain tables) shows exactly what `case_overview` would.
 * If too many wait (after an import, just after midnight), or the settle
 * itself fails, the list reads the live calculation as it always did.
 */
export type CaseSource = "case_saved" | "case_overview";
export async function caseSource(): Promise<CaseSource> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("case_figures_settle");
  if (error) {
    log.warn("case_figures_settle failed; reading the live calculation", { code: error.code });
    return "case_overview";
  }
  return data === true ? "case_saved" : "case_overview";
}

/**
 * One page of the register. RLS decides which cases the caller can see at all.
 *
 * Sorted and filtered by plain case fields (the usual case), the page's ids
 * are picked from `cases` and only those 50 get their schedule figures
 * worked out: asking `case_overview` to sort works out all 12,000 first
 * (1.9 s against 0.06 s). Sorting or filtering by a computed figure (schedule
 * index, delays, a PM) still reads `case_overview` directly.
 */
export async function listCases(
  filters: CaseFilters,
  pageSize: number = PAGE_SIZE,
  // `offset` reads the rows after the ones already on screen (the list growing,
  // plan 048); `count: false` then leaves the total out: the screen has it.
  // `source`: a screen with several reads asks once (caseSource) and passes it on
  options: { offset?: number; count?: boolean; source?: CaseSource | Promise<CaseSource> } = {},
): Promise<{ rows: CaseListRow[]; total: number }> {
  const supabase = await createClient();
  const source = await (options.source ?? caseSource());
  const page = filters.page ?? 1;
  const sort = filters.sort ?? "invoice_date";
  const dir = filters.dir ?? (filters.sort ? "asc" : "desc");
  // "blank" lists the cases with nothing in the column first (plan 065)
  const ascending = dir !== "desc";
  const nullsFirst = dir === "blank";
  const from = options.offset ?? (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const counted = options.count === false ? undefined : ("exact" as const);

  if (PLAIN_SORTS.has(sort) && !filters.pm && !filters.sched && !filters.contractor) {
    const {
      data: ids,
      error,
      count,
    } = await plainFilters(
      supabase
        .from("cases")
        .select("id", { count: counted })
        .order(sort, { ascending, nullsFirst })
        .order("invoice_id", { ascending: false })
        .range(from, to),
      filters,
    );
    if (error) throw error;
    const order = (ids ?? []).map((r) => r.id);
    if (order.length === 0) return { rows: [], total: count ?? 0 };
    // in batches: a long list of ids does not fit one request
    const batches: string[][] = [];
    for (let at = 0; at < order.length; at += 100) batches.push(order.slice(at, at + 100));
    const parts = await Promise.all(
      batches.map((ids) =>
        source === "case_saved"
          ? supabase.from("case_saved").select(LIST_COLUMNS).in("id", ids)
          : // the live view through its plan-keeping function (0050)
            supabase.rpc("case_overview_many", { p_ids: ids }).select(LIST_COLUMNS),
      ),
    );
    const data: CaseListRow[] = [];
    for (const part of parts) {
      if (part.error) throw part.error;
      data.push(...((part.data ?? []) as unknown as CaseListRow[]));
    }
    const byId = new Map(data.map((r) => [r.id, r]));
    return {
      rows: order.map((id) => byId.get(id)).filter((r): r is CaseListRow => Boolean(r)),
      total: count ?? 0,
    };
  }

  let query = plainFilters(
    supabase
      .from(source)
      .select(LIST_COLUMNS, { count: counted })
      .order(sort, { ascending, nullsFirst })
      .order("invoice_id", { ascending: false })
      .range(from, to),
    filters,
  );
  // "No PM" is the cases to assign: the running ones nobody holds. Without
  // the status it listed every old finished case too, thousands of rows whose
  // schedule was worked out for nothing, and ran out of time (plan 049).
  // A tick list of PMs (plan 088): a case held by any of them; "all but" leaves
  // out the cases any of them holds.
  const pm = readPick(filters.pm);
  if (pm) {
    const ids = pm.values.filter((value) => value !== PICK_NONE);
    const none = ids.length < pm.values.length;
    const parts: string[] = [];
    if (!pm.not) {
      if (ids.length > 0) parts.push(`pm_ids.ov.{${ids.join(",")}}`);
      if (none) parts.push(`and(pm_names.is.null,status.in.(${OPEN_STATUSES.join(",")}))`);
      query = query.or(parts.join(","));
    } else {
      if (ids.length > 0) query = query.or(`pm_ids.is.null,pm_ids.not.ov.{${ids.join(",")}}`);
      if (none) query = query.not("pm_names", "is", null);
    }
  }
  // The database then works out the schedule of the running cases only: the
  // same rows, in a third of the time (measured on the live data, plan 046).
  const sched = readPick(filters.sched);
  if (sched) {
    const schedules = spelled(sched, "late", LATE_SCHEDULES);
    if (sched.not) {
      query = query.or(`schedule_status.is.null,schedule_status.not.in.(${schedules.join(",")})`);
    } else {
      if (sched.values.every((one) => (RUNNING_SCHEDULES as readonly string[]).includes(one))) {
        query = query.in("status", [...RUNNING_STATUSES]);
      }
      query = query.in("schedule_status", schedules);
    }
  }
  const contractor = readPick(filters.contractor);
  const contractorIs = contractor ? pickCondition("contractor", contractor, "eq") : null;
  if (contractorIs) query = query.or(contractorIs);

  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: (data ?? []) as unknown as CaseListRow[], total: count ?? 0 };
}

/** The most cases one export holds: each row's schedule is worked out on the way. */
export const EXPORT_MOST = 2000;

/**
 * Every case the filters give, for the export (not only the rows on screen),
 * up to EXPORT_MOST. Read in pages: the API returns 1,000 rows a request.
 */
export async function listCasesForExport(
  filters: CaseFilters,
): Promise<{ rows: CaseListRow[]; total: number }> {
  const rows: CaseListRow[] = [];
  let total = 0;
  const source = await caseSource();
  for (let page = 1; (page - 1) * 1000 < EXPORT_MOST; page += 1) {
    const part = await listCases({ ...filters, page }, 1000, { source });
    total = part.total;
    rows.push(...part.rows);
    if (part.rows.length < 1000) break;
  }
  return { rows: rows.slice(0, EXPORT_MOST), total };
}

/** The contractors named on agreements the caller may read, for the filter. */
export async function listCaseContractors(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_case_contractors");
  if (error) throw error;
  return (data ?? []) as string[];
}

export type MyOpenTotals = {
  openCases: number;
  totalAmount: number;
  earned: number;
  hasTargets: boolean;
  monthTotal: number;
  totalAchieved: number;
  notUpdated: number;
};

/**
 * The totals over the caller's open cases, added up in the database in one
 * read (0062, plan 060): the cases list no longer reads every open case, every
 * gain and every target of the month to add them up here.
 */
export async function getMyOpenTotals(
  weekStart: string,
  month: string,
  source?: CaseSource | Promise<CaseSource>,
): Promise<MyOpenTotals> {
  const supabase = await createClient();
  const from_ = await (source ?? caseSource());
  const { data, error } = await supabase
    .rpc("my_open_totals", {
      p_week_start: weekStart,
      p_month: month,
      p_saved: from_ === "case_saved",
    })
    .single();
  if (error) throw error;
  return {
    openCases: Number(data.open_cases ?? 0),
    totalAmount: Number(data.total_amount ?? 0),
    earned: Number(data.earned ?? 0),
    hasTargets: data.has_targets === true,
    monthTotal: Number(data.month_total ?? 0),
    totalAchieved: Number(data.total_achieved ?? 0),
    notUpdated: Number(data.not_updated ?? 0),
  };
}

export type MonthProgress = {
  pocStart: number;
  pocNow: number;
  achievedPct: number;
  achievedEgp: number;
};

/**
 * Progress gained this month for the given cases (view case_month_progress,
 * 0031): what each started the month with, and the gain in % and EGP.
 * Asked for in batches: a long list of ids does not fit one request.
 */
export async function listMonthProgress(caseIds: string[]): Promise<Map<string, MonthProgress>> {
  const supabase = await createClient();
  const byCase = new Map<string, MonthProgress>();
  const batches: string[][] = [];
  for (let from = 0; from < caseIds.length; from += 100) {
    batches.push(caseIds.slice(from, from + 100));
  }
  // the batches together, not one after another
  const parts = await Promise.all(
    batches.map((ids) =>
      supabase
        .from("case_month_progress")
        .select("case_id, poc_start, poc_now, achieved_pct, achieved_egp")
        .in("case_id", ids),
    ),
  );
  for (const { data, error } of parts) {
    if (error) throw error;
    for (const row of data ?? []) {
      if (!row.case_id) continue;
      byCase.set(row.case_id, {
        pocStart: Number(row.poc_start ?? 0),
        pocNow: Number(row.poc_now ?? 0),
        achievedPct: Number(row.achieved_pct ?? 0),
        achievedEgp: Number(row.achieved_egp ?? 0),
      });
    }
  }
  return byCase;
}

type Source = CaseSource | Promise<CaseSource>;

/**
 * One case with its worked-out figures. The case page passes `source`
 * (caseSource(), asked once for the whole page): the saved figures when the
 * caller's are up to date (plan 054), the calculation otherwise.
 */
export async function getCase(id: string, source?: Source): Promise<CaseOverview | null> {
  const supabase = await createClient();
  if ((await source) === "case_saved") {
    const { data, error } = await supabase
      .from("case_saved")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data as CaseOverview | null;
  }
  // through the function that keeps its plan (0050): the same row and the
  // same read rules as the view, without planning the view on every read
  const { data, error } = await supabase.rpc("case_overview_one", { p_id: id }).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listAgreements(caseId: string): Promise<Agreement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("agreements")
    .select("*, agreement_progress(poc, invoice_no, invoice_date, entered_at, note)")
    .eq("case_id", caseId)
    .order("agreement_date", { ascending: true })
    .order("entered_at", { referencedTable: "agreement_progress", ascending: false });
  if (error) throw error;
  return data;
}

export async function listAssignments(caseId: string): Promise<AssignmentWithPm[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select("*, project_manager:project_managers!assignments_pm_id_fkey(id, name, is_active)")
    .eq("case_id", caseId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export async function listPocHistory(caseId: string): Promise<PocUpdate[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("poc_updates")
    .select("*, entered_by_profile:profiles!poc_updates_entered_by_fkey(full_name)")
    .eq("case_id", caseId)
    .order("entered_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

/** Admin only — RLS returns nothing to anyone else. */
export async function getCaseMargin(caseId: string): Promise<CaseMargin | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_margins")
    .select("*")
    .eq("case_id", caseId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Admin only — RLS returns nothing to anyone else. */
export async function listChanges(recordId: string): Promise<ChangeEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("change_log")
    .select("*, changed_by_profile:profiles!change_log_changed_by_fkey(full_name)")
    .eq("record_id", recordId)
    .order("changed_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

/** Does the signed-in person hold this case now? Asked of the database, not guessed. */
export async function holdsCase(caseId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("holds_case", { p_case_id: caseId });
  if (error) throw error;
  return data === true;
}

export type LegacyRule = { finishedBefore: string; paidBefore: string };

/** The two dates of the legacy rule (app_settings). */
export async function getLegacyRule(): Promise<LegacyRule> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["legacy_finished_before", "legacy_paid_before"]);
  if (error) throw error;
  return toLegacyRule(data ?? []);
}

/** The legacy rule from its two settings. Shared with the cases list's one read of its frame. */
export function toLegacyRule(rows: { key: string; value: unknown }[]): LegacyRule {
  const date = (key: string, fallback: string) => {
    const value = rows.find((row) => row.key === key)?.value;
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
  };
  return {
    finishedBefore: date("legacy_finished_before", "2026-01-01"),
    paidBefore: date("legacy_paid_before", "2025-01-01"),
  };
}

/** The case this one follows (sequence of works), with how and by how many days. */
export type CaseLink = {
  predecessorId: string;
  predecessorRef: string;
  predecessorScope: string | null;
  relation: CaseLinkRelation;
  lagDays: number;
};

/** A case of the same unit, as offered when linking a sequence of works. */
export type UnitCaseOption = {
  id: string;
  caseRef: string;
  scope: string | null;
  plannedStart: string | null;
  plannedFinish: string | null;
};

export async function getCaseLink(caseId: string, source?: Source): Promise<CaseLink | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_links")
    .select("predecessor_id, relation, lag_days")
    .eq("case_id", caseId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: other, error: otherError } = await supabase
    .from((await source) ?? "case_overview")
    .select("case_ref, scope_of_work")
    .eq("id", data.predecessor_id)
    .maybeSingle();
  if (otherError) throw otherError;
  return {
    predecessorId: data.predecessor_id,
    predecessorRef: other?.case_ref ?? "another case",
    predecessorScope: other?.scope_of_work ?? null,
    relation: data.relation as CaseLinkRelation,
    lagDays: data.lag_days,
  };
}

/** The cases whose dates follow this one. */
export async function listFollowers(
  caseId: string,
  source?: Source,
): Promise<{ id: string; caseRef: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_links")
    .select("case_id")
    .eq("predecessor_id", caseId);
  if (error) throw error;
  if (data.length === 0) return [];
  const { data: rows, error: rowsError } = await supabase
    .from((await source) ?? "case_overview")
    .select("id, case_ref")
    .in(
      "id",
      data.map((row) => row.case_id),
    )
    .order("case_ref", { ascending: true });
  if (rowsError) throw rowsError;
  return rows.flatMap((row) => (row.id ? [{ id: row.id, caseRef: row.case_ref ?? "" }] : []));
}

export type UnitCase = {
  id: string;
  caseRef: string;
  quotationId: number | string | null;
  scope: string | null;
  status: string | null;
  poc: number | null;
};

/** Every case of the unit the person may see, this one included: to step from one to the next. */
export async function listUnitCases(unitCode: string, source?: Source): Promise<UnitCase[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from((await source) ?? "case_overview")
    .select("id, case_ref, quotation_id, scope_of_work, service, status, poc_current, category")
    .eq("unit_code", unitCode)
    .neq("record_class", "historic")
    .order("category", { ascending: true })
    .order("invoice_id", { ascending: true })
    .limit(60);
  if (error) throw error;
  return toUnitCases(data);
}

/** The rows of a unit's cases as the page lists them. Shared with the case page's one read. */
export function toUnitCases(
  rows: Pick<
    CaseOverview,
    | "id"
    | "case_ref"
    | "quotation_id"
    | "scope_of_work"
    | "service"
    | "status"
    | "poc_current"
    | "category"
  >[],
): UnitCase[] {
  return rows.flatMap((row) =>
    row.id
      ? [
          {
            id: row.id,
            caseRef: row.case_ref ?? "",
            quotationId: row.quotation_id,
            scope: row.scope_of_work ?? row.service,
            status: row.status,
            poc: row.category === "works" ? row.poc_current : null,
          },
        ]
      : [],
  );
}

/** The other works cases of the unit: the ones a sequence of works can follow. */
export async function listUnitCaseOptions(
  unitCode: string,
  exceptCaseId: string,
  source?: Source,
): Promise<UnitCaseOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from((await source) ?? "case_overview")
    .select("id, case_ref, scope_of_work, planned_start, max_planned, planned_finish")
    .eq("unit_code", unitCode)
    .eq("category", "works")
    .neq("id", exceptCaseId)
    .order("case_ref", { ascending: true })
    .limit(200);
  if (error) throw error;
  return data.flatMap((row) =>
    row.id
      ? [
          {
            id: row.id,
            caseRef: row.case_ref ?? "",
            scope: row.scope_of_work,
            plannedStart: row.planned_start,
            plannedFinish: row.max_planned ?? row.planned_finish,
          },
        ]
      : [],
  );
}

/**
 * The works cases added to the register in the last two weeks, the newest
 * first, for the bell in the header (plan 080). RLS decides whose: a PM gets
 * their own. A failed read gives none: the bell never takes a page down.
 */
export async function listNewCases(): Promise<NewCase[]> {
  try {
    const supabase = await createClient();
    const since = new Date(Date.now() - NEW_CASE_DAYS * 86_400_000).toISOString();
    const { data, error } = await supabase
      .from("cases")
      .select("id, case_ref, unit_code, client_name, zone, stream, created_at")
      .eq("category", "works")
      .neq("record_class", "historic")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(NEW_CASE_MOST);
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id,
      ref: row.case_ref ?? "",
      unit: row.unit_code,
      client: row.client_name,
      zone: row.zone,
      stream: row.stream,
      addedAt: row.created_at,
    }));
  } catch (error) {
    log.error("cases.new_cases_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

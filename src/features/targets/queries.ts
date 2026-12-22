import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { caseSource, type CaseSource } from "@/features/cases/queries";

export type MonthTarget = Tables<"month_targets">;
export type TargetMonth = Tables<"target_months">;

export async function getTargetMonth(month: string): Promise<TargetMonth | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("target_months")
    .select("*")
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The month's current targets. RLS: everything for admins and viewers; a PM, own issued ones. */
// What the Targets screen reads of a line: not `*`, the rest is never shown
// and every value read is processing on the free hosting plan (plan 086).
const TARGET_COLUMNS =
  "case_id, case_ref, stream, unit_code, scope, pm_names, contractor, amount_before_vat_egp, current_poc, poc_now, deadline_date, deadline_pct, raised_pct, override_pct, override_note, final_pct, target_hold, target_hold_note" as const;
export type MonthTargetLine = Pick<
  MonthTarget,
  | "case_id"
  | "case_ref"
  | "stream"
  | "unit_code"
  | "scope"
  | "pm_names"
  | "contractor"
  | "amount_before_vat_egp"
  | "current_poc"
  | "poc_now"
  | "deadline_date"
  | "deadline_pct"
  | "raised_pct"
  | "override_pct"
  | "override_note"
  | "final_pct"
  | "target_hold"
  | "target_hold_note"
>;

export async function listMonthTargets(
  month: string,
  // the page asks once (caseSource) and passes it on: the list over the saved
  // case figures when they are up to date, the calculated one if not (0061)
  source: Promise<CaseSource> = caseSource(),
): Promise<MonthTargetLine[]> {
  const supabase = await createClient();
  const view = (await source) === "case_saved" ? "month_targets_saved" : "month_targets";
  const rows: MonthTargetLine[] = [];
  // the API returns at most 1,000 rows per request
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from(view)
      .select(TARGET_COLUMNS)
      .eq("month", month)
      .order("stream", { ascending: true })
      .order("deadline_date", { ascending: true, nullsFirst: false })
      .order("case_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

/**
 * The quotation number of each case with a target in the month: the Targets
 * list names a case by its quotation (GS-quotation), as the planning sheets
 * do (plan 052). RLS: a PM gets their own cases'.
 */
export async function listTargetQuotations(
  month: string,
  // the month's row, when the page already reads it: only its current
  // generation is listed (an earlier recalculation's rows are kept, unused)
  state: Promise<TargetMonth | null> = getTargetMonth(month),
): Promise<Map<string, number>> {
  const supabase = await createClient();
  const quotations = new Map<string, number>();
  const current = await state;
  if (!current) return quotations;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("case_targets")
      .select("case_id, cases(quotation_id)")
      .eq("month", month)
      .eq("generation", current.generation)
      .order("case_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data) {
      if (row.cases?.quotation_id) quotations.set(row.case_id, row.cases.quotation_id);
    }
    if (data.length < 1000) break;
  }
  return quotations;
}

/** The same for a few cases by id (the ones with progress and no target). */
export async function listQuotationsOfCases(ids: string[]): Promise<Map<string, number>> {
  const quotations = new Map<string, number>();
  if (ids.length === 0) return quotations;
  const supabase = await createClient();
  for (let from = 0; from < ids.length; from += 100) {
    const { data, error } = await supabase
      .from("cases")
      .select("id, quotation_id")
      .in("id", ids.slice(from, from + 100));
    if (error) throw error;
    for (const row of data) if (row.quotation_id) quotations.set(row.id, row.quotation_id);
  }
  return quotations;
}

/**
 * Cases that gained progress in the month and have no target in it (added or
 * assigned mid-month): shaped like a target of nothing, so the review counts
 * what they gained. RLS: a PM gets their own.
 */
export async function listExtraProgress(
  month: string,
  source: Promise<CaseSource> = caseSource(),
): Promise<MonthTarget[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    (await source) === "case_saved" ? "month_extra_progress_saved" : "month_extra_progress",
    { p_month: month },
  );
  if (error) throw error;
  return (data ?? []).map((row) => ({
    month,
    generation: null,
    case_id: row.case_id,
    stream: row.stream,
    amount_before_vat_egp: row.amount_before_vat_egp,
    current_poc: row.poc_start,
    deadline_date: null,
    deadline_pct: 0,
    raised_pct: 0,
    proposal_pct: 0,
    override_pct: null,
    override_note: null,
    override_by: null,
    final_pct: 0,
    month_status: null,
    case_ref: row.case_ref,
    unit_code: row.unit_code,
    scope: row.scope,
    case_status: row.case_status,
    pm_names: row.pm_names,
    pm_ids: row.pm_ids,
    final_egp: 0,
    poc_now: row.poc_now,
    contractor: row.contractor,
    target_hold: false,
    target_hold_note: null,
  }));
}

/** One case's target for a month. RLS: a PM gets it only once the month is issued. */
export async function getCaseMonthTarget(
  caseId: string,
  month: string,
): Promise<{ pct: number | null; egp: number | null; issued: boolean } | null> {
  const supabase = await createClient();
  // The two tables behind `month_targets`, not the view: the view also joins
  // the PMs, the progress, the agreements and the holds, each under its own
  // read rule, for three figures that need none of them. Same rows: the same
  // read rules apply to `case_targets` and `target_months` here.
  const [{ data: monthRow, error: monthError }, { data: rows, error }] = await Promise.all([
    supabase.from("target_months").select("generation, status").eq("month", month).maybeSingle(),
    supabase
      .from("case_targets")
      .select("generation, final_pct, amount_before_vat_egp")
      .eq("month", month)
      .eq("case_id", caseId),
  ]);
  if (monthError) throw monthError;
  if (error) throw error;
  return monthTargetOf(monthRow, rows ?? []);
}

/**
 * A case's target of a month from the month's row and the case's target rows
 * (one per generation): the current generation's. Shared with the case page's
 * one read (`case_page`, plan 061).
 */
export function monthTargetOf(
  monthRow: { generation: number; status: string } | null,
  rows: {
    generation: number;
    final_pct: number | null;
    amount_before_vat_egp: number | null;
  }[],
): { pct: number | null; egp: number | null; issued: boolean } | null {
  const data = monthRow ? rows.find((r) => r.generation === monthRow.generation) : null;
  if (!data || !monthRow) return null;
  const pct = data.final_pct === null ? null : Number(data.final_pct);
  return {
    pct,
    egp:
      pct === null || data.amount_before_vat_egp === null
        ? null
        : pct * Number(data.amount_before_vat_egp),
    issued: monthRow.status === "issued",
  };
}

/** The requirement per stream. Empty for anyone who may not see finance figures. */
export async function getRequirements(month: string): Promise<Record<string, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("target_requirements")
    .select("stream, amount_egp")
    .eq("month", month);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.stream, Number(r.amount_egp)]));
}

/** Actual revenue (before VAT) for a closed month, per case. Empty without two months of files. */
export async function getActuals(
  month: string,
): Promise<{ byCase: Map<string, number>; byStream: Record<string, number>; available: boolean }> {
  const supabase = await createClient();
  const byCase = new Map<string, number>();
  const byStream: Record<string, number> = {};
  let count = 0;
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("case_actuals")
      .select("case_id, stream, actual_before_vat")
      .eq("month", month)
      // a fixed, unique order: pages of an unordered read can repeat or skip rows
      .order("finance_system")
      .order("key_id")
      .range(from, from + 999);
    if (error) throw error;
    for (const r of data) {
      count++;
      const value = Number(r.actual_before_vat ?? 0);
      if (r.case_id) byCase.set(r.case_id, (byCase.get(r.case_id) ?? 0) + value);
      const key = r.stream ?? "unmatched";
      byStream[key] = (byStream[key] ?? 0) + value;
    }
    if (data.length < 1000) break;
  }
  return { byCase, byStream, available: count > 0 };
}

/**
 * The issued target of the given cases only: what a page of the cases list
 * shows per row (the whole month's targets are read for the totals, apart).
 */
export async function listMonthTargetsOfCases(
  month: string,
  caseIds: string[],
): Promise<Map<string, { final_pct: number | null; final_egp: number | null }>> {
  const supabase = await createClient();
  const byCase = new Map<string, { final_pct: number | null; final_egp: number | null }>();
  const batches: string[][] = [];
  for (let from = 0; from < caseIds.length; from += 100) {
    batches.push(caseIds.slice(from, from + 100));
  }
  const parts = await Promise.all(
    batches.map((ids) =>
      supabase
        .from("month_targets")
        .select("case_id, final_pct, final_egp, month_status")
        .eq("month", month)
        .in("case_id", ids),
    ),
  );
  for (const { data, error } of parts) {
    if (error) throw error;
    for (const row of data ?? []) {
      // Only an issued month counts (RLS already hides drafts from PMs).
      if (row.case_id && row.month_status === "issued") {
        byCase.set(row.case_id, { final_pct: row.final_pct, final_egp: row.final_egp });
      }
    }
  }
  return byCase;
}

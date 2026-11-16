import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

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
export async function listMonthTargets(month: string): Promise<MonthTarget[]> {
  const supabase = await createClient();
  const rows: MonthTarget[] = [];
  // the API returns at most 1,000 rows per request
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("month_targets")
      .select("*")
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

/** The requirement per stream. Empty for anyone who may not see finance figures. */
/** One case's target for a month. RLS: a PM gets it only once the month is issued. */
export async function getCaseMonthTarget(
  caseId: string,
  month: string,
): Promise<{ pct: number | null; egp: number | null; issued: boolean } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("month_targets")
    .select("final_pct, final_egp, month_status")
    .eq("month", month)
    .eq("case_id", caseId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    pct: data.final_pct === null ? null : Number(data.final_pct),
    egp: data.final_egp === null ? null : Number(data.final_egp),
    issued: data.month_status === "issued",
  };
}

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

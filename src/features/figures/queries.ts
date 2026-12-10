import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FiguresState } from "./schema";

/**
 * The job's state for the admin's card: three small reads of plain tables
 * (RLS: an admin; anyone else gets nothing back).
 */
export async function getFiguresState(): Promise<FiguresState> {
  const supabase = await createClient();
  const [state, waiting, check] = await Promise.all([
    supabase.from("case_figures_state").select("full_at, ran_at, redo_at").maybeSingle(),
    supabase
      .from("case_figures")
      .select("case_id", { count: "exact", head: true })
      .eq("stale", true),
    supabase
      .from("case_figures_checks")
      .select("checked_at, drift, looked_at")
      .order("checked_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (state.error) throw state.error;
  if (waiting.error) throw waiting.error;
  if (check.error) throw check.error;
  return {
    fullAt: state.data?.full_at ?? null,
    ranAt: state.data?.ran_at ?? null,
    redoAsked: Boolean(state.data?.redo_at),
    waiting: waiting.count ?? 0,
    lastCheck: check.data
      ? { at: check.data.checked_at, drift: check.data.drift, lookedAt: check.data.looked_at }
      : null,
  };
}

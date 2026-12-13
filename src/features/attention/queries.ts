import "server-only";
import { createClient } from "@/lib/supabase/server";
import { caseSource } from "@/features/cases/queries";
import { ATTENTION_CHECKS, type AttentionKey } from "./checks";

/** One case of the opened Due actions list, as the database hands it over. */
export type DueCase = {
  id: string;
  case_ref: string | null;
  unit_code: string | null;
  quotation_id: number | null;
  stream: string | null;
  scope_of_work: string | null;
  service: string | null;
  status: string;
  schedule_status: string | null;
  pm_names: string | null;
  poc_current: number | null;
  poc_week_start: string | null;
  max_contractual: string | null;
};

export type DueActions = {
  /** Open works cases the caller may see (of the chosen PM, when one is chosen). */
  open: number;
  /** Of those, the cases with nothing due. */
  clean: number;
  /** Every PM name on the open cases, for the PM buttons. */
  pmNames: string[];
  /** Cases in each box (of the chosen PM, when one is chosen). */
  counts: Record<AttentionKey, number>;
  /** The box opened; null when the newsletters' box is. */
  active: AttentionKey | null;
  /** The cases of the opened box. */
  rows: DueCase[];
};

const KEYS = ATTENTION_CHECKS.map((check) => check.key) as AttentionKey[];

/**
 * Due actions, sorted and counted in the database in one read (`due_actions`,
 * 0064, plan 061): the boxes' numbers and the cases of the one box opened.
 * The caller's read rules decide the cases (all for admins and viewers, a
 * PM's own). `order`: the boxes as this person sees them, their own first:
 * with no box asked for, the first that has cases opens. From the saved
 * figures when the caller's are up to date (plan 054).
 */
export async function getDueActions(
  order: AttentionKey[],
  check: string | undefined,
  pm: string,
): Promise<DueActions> {
  const supabase = await createClient();
  const source = await caseSource();
  const { data, error } = await supabase.rpc("due_actions", {
    p_saved: source === "case_saved",
    p_order: order,
    // the generated types make every argument a required string (PROJECT.md)
    p_check: (check || null) as unknown as string,
    p_pm: (pm || null) as unknown as string,
  });
  if (error) throw error;
  const got = (data ?? {}) as {
    open?: number;
    clean?: number;
    pm_names?: string[];
    counts?: Record<string, number>;
    active?: string | null;
    rows?: DueCase[];
  };
  const counts = Object.fromEntries(
    KEYS.map((key) => [key, Number(got.counts?.[key] ?? 0)]),
  ) as Record<AttentionKey, number>;
  return {
    open: Number(got.open ?? 0),
    clean: Number(got.clean ?? 0),
    pmNames: got.pm_names ?? [],
    counts,
    active: KEYS.find((key) => key === got.active) ?? null,
    rows: got.rows ?? [],
  };
}

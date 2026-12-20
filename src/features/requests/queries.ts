import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { caseSource } from "@/features/cases/queries";

export type CaseRequest = Tables<"case_requests"> & {
  requester: Pick<Tables<"profiles">, "full_name"> | null;
  decider: Pick<Tables<"profiles">, "full_name"> | null;
};
export type CaseHold = Tables<"case_holds">;
export type HoldTotals = Tables<"case_hold_totals">;

const WITH_PEOPLE =
  "*, requester:profiles!case_requests_requested_by_fkey(full_name), " +
  "decider:profiles!case_requests_decided_by_fkey(full_name)";

/** Every request and direct change on a case, newest first. RLS: as the case. */
export async function listCaseRequests(caseId: string): Promise<CaseRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_requests")
    .select(WITH_PEOPLE)
    .eq("case_id", caseId)
    .order("requested_at", { ascending: false });
  if (error) throw error;
  return data as unknown as CaseRequest[];
}

export async function listCaseHolds(caseId: string): Promise<CaseHold[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_holds")
    .select("*")
    .eq("case_id", caseId)
    .order("started_on", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getHoldTotals(caseId: string): Promise<HoldTotals | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_hold_totals")
    .select("*")
    .eq("case_id", caseId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export type WaitingRequest = CaseRequest & {
  case: {
    id: string;
    case_ref: string | null;
    unit_code: string | null;
    scope_of_work: string | null;
    status: Tables<"cases">["status"];
    pm_names: string | null;
    max_planned: string | null;
    max_contractual: string | null;
    poc_current: number | null;
  } | null;
};

/** The admin's queue: every waiting request, oldest first, with its case's current finishes. */
export async function listWaitingRequests(): Promise<WaitingRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_requests")
    .select(WITH_PEOPLE)
    .eq("status", "waiting")
    .order("requested_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  const requests = data as unknown as CaseRequest[];
  if (requests.length === 0) return [];
  const source = await caseSource();
  const { data: cases, error: casesError } = await supabase
    .from(source)
    .select(
      "id, case_ref, unit_code, scope_of_work, status, pm_names, max_planned, max_contractual, poc_current",
    )
    .in(
      "id",
      requests.map((r) => r.case_id),
    );
  if (casesError) throw casesError;
  const byId = new Map((cases ?? []).map((c) => [c.id, c]));
  return requests.map((r) => ({
    ...r,
    case: (byId.get(r.case_id) as WaitingRequest["case"]) ?? null,
  }));
}

/** How many requests wait for the admin (the menu's count). */
export async function countWaitingRequests(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("case_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "waiting");
  if (error) throw error;
  return count ?? 0;
}

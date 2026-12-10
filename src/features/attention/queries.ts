import "server-only";
import { createClient } from "@/lib/supabase/server";
import { OPEN_STATUSES } from "@/features/cases/labels";
import { caseSource } from "@/features/cases/queries";
import type { AttentionCase } from "./checks";

const COLUMNS =
  "id, case_ref, unit_code, quotation_id, stream, scope_of_work, service, status, pm_names, client_email, " +
  "contractual_duration_days, duration_days, invoice_paid_on, amount_before_vat_egp, poc_current, " +
  "poc_week_start, schedule_status, max_contractual, placeholder_invoice_number";

/**
 * Every open works case the caller may see (RLS: all for admins and viewers,
 * a PM's own). Read in pages: the API returns at most 1,000 rows a request.
 * From the saved figures when the caller's are up to date (plan 054).
 */
export async function listOpenWorksCases(): Promise<AttentionCase[]> {
  const supabase = await createClient();
  const source = await caseSource();
  const rows: AttentionCase[] = [];
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await supabase
      .from(source)
      .select(COLUMNS)
      .eq("category", "works")
      .neq("record_class", "historic")
      .in("status", OPEN_STATUSES)
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as AttentionCase[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/**
 * What is due on cases beyond their own fields: client emails to send and
 * requests waiting for a decision. RLS: a PM gets their own cases' only.
 */
export async function listDueFacts(): Promise<{
  emailsDue: Map<string, ("welcome" | "handover")[]>;
  requestsWaiting: Set<string>;
}> {
  const supabase = await createClient();
  const emailsDue = new Map<string, ("welcome" | "handover")[]>();
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await supabase
      .from("case_email_status")
      .select("case_id, kind")
      .eq("email_state", "due")
      .order("case_id")
      .order("kind")
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data ?? []) {
      if (!row.case_id || (row.kind !== "welcome" && row.kind !== "handover")) continue;
      emailsDue.set(row.case_id, [...(emailsDue.get(row.case_id) ?? []), row.kind]);
    }
    if (!data || data.length < 1000) break;
  }
  const { data: waiting, error: waitingError } = await supabase
    .from("case_requests")
    .select("case_id")
    .eq("status", "waiting")
    .limit(1000);
  if (waitingError) throw waitingError;
  return { emailsDue, requestsWaiting: new Set((waiting ?? []).map((r) => r.case_id)) };
}

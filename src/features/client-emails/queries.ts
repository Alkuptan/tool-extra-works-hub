import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type EmailTemplate = Tables<"email_templates">;
export type EmailStatus = Tables<"case_email_status">;
export type SentEmail = Tables<"client_emails"> & {
  marker: Pick<Tables<"profiles">, "full_name"> | null;
};

export async function getTemplates(): Promise<Record<string, EmailTemplate>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("email_templates").select("*");
  if (error) throw error;
  return Object.fromEntries(data.map((t) => [t.kind, t]));
}

/** Default key points per scope (lower-cased), '*' for any scope. */
export async function getKeyPoints(): Promise<Record<string, string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("welcome_key_points").select("scope, points");
  if (error) throw error;
  return Object.fromEntries(data.map((k) => [k.scope.toLowerCase(), k.points]));
}

export async function getSurveyLink(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "survey_link")
    .maybeSingle();
  if (error) throw error;
  return typeof data?.value === "string" ? data.value : "";
}

/** Emails recorded as sent on a case, newest first (undone ones included, marked). */
export async function listCaseEmails(caseId: string): Promise<SentEmail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_emails")
    .select("*, marker:profiles!client_emails_marked_by_fkey(full_name)")
    .contains("case_ids", [caseId])
    .order("marked_at", { ascending: false });
  if (error) throw error;
  return data as unknown as SentEmail[];
}

/** Due and sent emails. RLS: all for admins and viewers; a PM, their own cases. */
export async function listEmailStatus(filters: {
  state?: "due" | "sent";
  kind?: "welcome" | "handover";
  caseId?: string;
}): Promise<EmailStatus[]> {
  const supabase = await createClient();
  const rows: EmailStatus[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    let query = supabase
      .from("case_email_status")
      .select("*")
      .order("days_waiting", { ascending: false, nullsFirst: false })
      .order("sent_on", { ascending: false, nullsFirst: false })
      // unique tie-breakers, so pages never repeat or skip a row
      .order("case_id")
      .order("kind")
      .range(from, from + 999);
    if (filters.state) query = query.eq("email_state", filters.state);
    if (filters.kind) query = query.eq("kind", filters.kind);
    if (filters.caseId) query = query.eq("case_id", filters.caseId);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

export async function countDueEmails(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("case_email_status")
    .select("case_id", { count: "exact", head: true })
    .eq("email_state", "due");
  if (error) throw error;
  return count ?? 0;
}

/** Other cases on the same unit at 100% and not yet handed over, to combine in one email. */
export async function listHandoverCompanions(
  caseId: string,
  unitCode: string,
): Promise<EmailStatus[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_email_status")
    .select("*")
    .eq("unit_code", unitCode)
    .eq("kind", "handover")
    .eq("email_state", "due")
    .neq("case_id", caseId);
  if (error) throw error;
  return data;
}

/** What the handover page prints for the companion cases: amount and start. */
export async function listHandoverFigures(
  caseIds: string[],
): Promise<Record<string, { amountEgp: number; start: string | null }>> {
  if (caseIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select("id, total_incl_vat_egp, actual_start")
    .in("id", caseIds);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((row) => [
      row.id,
      { amountEgp: Number(row.total_incl_vat_egp ?? 0), start: row.actual_start },
    ]),
  );
}

/**
 * The photos chosen on the unit's newsletter, in its order: what the handover
 * page starts with. RLS: whoever reads the unit's newsletter. Served from this
 * origin (`/photo/<id>`), as the page's picture is drawn in the browser.
 */
export async function listUnitNewsletterPhotos(
  unitCode: string,
): Promise<{ url: string; description: string }[]> {
  const supabase = await createClient();
  const { data: unitId, error: unitError } = await supabase.rpc("unit_id_for_code", {
    p_code: unitCode,
  });
  if (unitError) throw unitError;
  if (!unitId) return [];
  const { data, error } = await supabase
    .from("unit_photos")
    .select("id, description")
    .eq("unit_id", unitId)
    .eq("is_selected", true)
    .order("sort_order")
    .order("created_at")
    .limit(6);
  if (error) throw error;
  return (data ?? []).map((photo) => ({
    url: `/photo/${photo.id}`,
    description: photo.description,
  }));
}

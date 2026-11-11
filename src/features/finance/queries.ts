import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type FinanceRow = Tables<"finance_comparison">;
export type FinanceUpload = Tables<"finance_uploads"> & {
  uploader: Pick<Tables<"profiles">, "full_name"> | null;
};

/** Admins; viewers only when switched on; PMs never. Asked of the database. */
export async function canSeeFinance(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sees_finance");
  if (error) throw error;
  return data === true;
}

export async function financeVisibleToViewers(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "finance_visible_to_viewers")
    .maybeSingle();
  if (error) throw error;
  return data?.value === true;
}

/**
 * Every line of the latest upload of each system, matched to the register.
 * The API returns at most 1,000 rows per request, so this reads in pages.
 */
export async function listFinanceComparison(): Promise<FinanceRow[]> {
  const supabase = await createClient();
  const pageSize = 1000;
  const rows: FinanceRow[] = [];
  for (let from = 0; from < 20000; from += pageSize) {
    const { data, error } = await supabase
      .from("finance_comparison")
      .select("*")
      .order("difference", { ascending: false })
      .order("finance_system", { ascending: true })
      .order("key_id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

export async function listFinanceUploads(): Promise<FinanceUpload[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_uploads")
    .select("*, uploader:profiles!finance_uploads_uploaded_by_fkey(full_name)")
    .order("uploaded_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data as unknown as FinanceUpload[];
}

/** The finance line a case belongs to: its invoice (GS) or its quotation (RE). */
export async function getCaseFinance(
  system: string,
  invoiceId: number | null,
  quotationId: number | null,
): Promise<FinanceRow | null> {
  const key = system === "GS" ? invoiceId : quotationId;
  if (!key) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("finance_comparison")
    .select("*")
    .eq("finance_system", system)
    .eq("key_id", key)
    .maybeSingle();
  if (error) throw error;
  return data;
}

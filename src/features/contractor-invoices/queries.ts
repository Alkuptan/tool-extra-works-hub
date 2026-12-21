import "server-only";

import { createClient } from "@/lib/supabase/server";

/** A saved invoice without its lines: what the list of saved months shows. */
export type SavedInvoice = {
  month: string;
  system: "GS" | "OD";
  contractor: "golf" | "marina";
  fileName: string;
  linesRead: number;
  /** The lines kept: those that moved or are not at 100%. */
  linesKept: number;
  invoiceClaimed: number | null;
  invoiceApproved: number | null;
  revenueApproved: number | null;
  revenuePm: number | null;
  savedAt: string;
  savedBy: string | null;
};

/** The saved invoice reviews, the latest month first (admin only by RLS; a few rows a month). */
export async function listSavedInvoices(): Promise<SavedInvoice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contractor_invoices")
    .select(
      "month, finance_system, contractor, file_name, lines_read, invoice_claimed, invoice_approved, revenue_approved, revenue_pm, saved_at, lines_kept, profiles:saved_by (full_name)",
    )
    .order("month", { ascending: false })
    .order("finance_system")
    .order("contractor")
    .limit(400);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    month: row.month,
    system: row.finance_system as SavedInvoice["system"],
    contractor: row.contractor as SavedInvoice["contractor"],
    fileName: row.file_name,
    linesRead: row.lines_read,
    linesKept: row.lines_kept ?? 0,
    invoiceClaimed: row.invoice_claimed,
    invoiceApproved: row.invoice_approved,
    revenueApproved: row.revenue_approved,
    revenuePm: row.revenue_pm,
    savedAt: row.saved_at,
    savedBy: (row.profiles as { full_name: string | null } | null)?.full_name ?? null,
  }));
}

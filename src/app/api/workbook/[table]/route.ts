/**
 * One table for the admin's "Download workbook now" and "Download a full
 * copy" buttons (docs/SPEC.md thing 19). Signed in (the middleware sends anyone else to the login page)
 * and admin only (the database function refuses everyone else). The database
 * returns plain CSV (0023), streamed on unchanged; the browser builds the
 * workbook.
 */
import { createClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";

const TABLES: Record<string, string> = {
  cases: "cases",
  "pm-targets": "pm_targets",
  "contractor-targets": "contractor_targets",
  units: "units",
  "monthly-figures": "monthly_figures",
  "product-counts": "product_counts",
};

/** The history tables of "Download a full copy" (0029). */
const FULL_COPY: Record<string, string> = {
  "case-extras": "case_extras",
  progress: "progress",
  assignments: "assignments",
  changes: "changes",
  "unit-log": "unit_log",
  requests: "requests",
  holds: "holds",
  agreements: "agreements",
  people: "people",
  "unit-clients": "unit_clients",
  "saved-invoices": "saved_invoices",
  "saved-invoice-lines": "saved_invoice_lines",
};

export async function GET(_request: Request, { params }: { params: Promise<{ table: string }> }) {
  const { table } = await params;
  const key = table.replace(/\.csv$/i, "").toLowerCase();
  const name = TABLES[key] ?? FULL_COPY[key];
  if (!name) return new Response("Unknown table.", { status: 404 });
  const rpc = TABLES[key] ? "admin_feed_csv_raw" : "admin_backup_csv_raw";

  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return new Response("Sign in first.", { status: 401 });

  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${rpc}`, {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "text/csv",
    },
    body: JSON.stringify({ p_table: name }),
  });
  if (!res.ok || !res.body) {
    const text = await res.text();
    if (text.includes('"42501"')) return new Response("Admins only.", { status: 403 });
    log.error("workbook table failed", new Error(text.slice(0, 300)), { table: name });
    return new Response("The data could not be read just now. Try again in a minute.", {
      status: 503,
    });
  }
  return new Response(res.body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" },
  });
}

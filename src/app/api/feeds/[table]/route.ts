/**
 * A data feed link for other teams' Excel (Power Query) and Power BI
 * (docs/SPEC.md → thing 19, DECISIONS 0033).
 *
 *   /api/feeds/cases.csv?key=…
 *
 * No sign-in: the key in the link is the permission. The database checks it
 * (`feed_csv`, which stores only the key's fingerprint) and builds the CSV
 * in one statement, so this route only passes the text on.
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

/**
 * The Cases table, asked for 1,000 cases at a time (migration 0021): in one
 * piece the cloud database needed longer than an unsigned call may take.
 */
async function casesInParts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  key: string,
): Promise<{ data: string | null; error: unknown }> {
  const parts: string[] = [];
  for (let part = 0; part <= 100; part++) {
    const { data, error } = await supabase.rpc("feed_cases_part", { p_key: key, p_part: part });
    if (error) return { data: null, error };
    if (data === null) return { data: null, error: null }; // wrong or revoked key
    if (data === "") break;
    parts.push(data);
  }
  return { data: parts.join("\n"), error: null };
}

export async function GET(request: Request, { params }: { params: Promise<{ table: string }> }) {
  const { table } = await params;
  const name = TABLES[table.replace(/\.csv$/i, "").toLowerCase()];
  const url = new URL(request.url);
  const key = url.searchParams.get("key") ?? request.headers.get("x-feed-key") ?? "";
  if (!name || key.length < 32 || key.length > 128) {
    return new Response("Unknown table or link.", { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } =
    name === "cases"
      ? await casesInParts(supabase, key)
      : await supabase.rpc("feed_csv", { p_key: key, p_table: name });
  if (error) {
    log.error("data feed failed", error, { table: name });
    return new Response("The data could not be read just now. Try again in a minute.", {
      status: 503,
    });
  }
  if (data === null) {
    return new Response("Unknown table or link, or the link was revoked.", { status: 404 });
  }

  // The byte-order mark makes Excel read the CSV as UTF-8.
  return new Response(`﻿${data}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `inline; filename="${table.replace(/\.csv$/i, "")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

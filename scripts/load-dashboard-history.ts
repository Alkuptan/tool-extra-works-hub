/**
 * One-time load of the Planning Dashboard workbook's history (roadmap item 6):
 * monthly revenue / targets / deferred per stream, gross profit, studied and
 * paid per product, and the Baseline & Updates and Appreciations & Escalations
 * logs. Safe to re-run: monthly figures are upserted; the logs load only once.
 *
 *   pnpm load-dashboard:local    (local database, .env.local)
 *   pnpm load-dashboard          (cloud, .env.production.local)
 *
 * Reads brief/data/Planning Dashboard.xlsx. Column positions are those of the
 * workbook's "Dir" tab: the first revenue and sales blocks are Before
 * Delivery, the second After Delivery; of the two deferred columns the first
 * is After Delivery, the second Before Delivery (checked against finance's
 * own deferred files of October 2026).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";

const file = join(process.cwd(), "brief", "data", "Planning Dashboard.xlsx");
type Row = unknown[];

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
// Excel dates arrive as local midnight (e.g. 1 Feb = 31 Jan 22:00 UTC in Cairo);
// moving to midday before reading the calendar date makes that harmless.
function dayOf(v: unknown): string | null {
  if (!(v instanceof Date) || Number.isNaN(v.getTime())) return null;
  const d = new Date(v.getTime() + 12 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function monthOf(v: unknown): string | null {
  const day = dayOf(v);
  return day ? `${day.slice(0, 7)}-01` : null;
}
/** The tab as rows, always counted from column A (so index 2 is column C). */
function rows(wb: XLSX.WorkBook, sheet: string): Row[] {
  const ws = wb.Sheets[sheet];
  if (!ws?.["!ref"]) throw new Error(`The workbook has no "${sheet}" tab.`);
  const end = XLSX.utils.decode_range(ws["!ref"]).e;
  return XLSX.utils.sheet_to_json<Row>(ws, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
    range: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: end }),
  });
}

async function main() {
  if (!existsSync(file)) {
    console.error(`Missing ${file}. Copy the current Planning Dashboard.xlsx there first.`);
    process.exit(1);
  }
  const wb = XLSX.read(readFileSync(file), { cellDates: true });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY in the env file.");
    process.exit(1);
  }
  // service key, as scripts/load-initial-data.ts: this is a one-off server-side load
  const supabase = createClient<Database>(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ---- Dir: revenue, targets, deferred (columns by letter: C=2 … AC=28)
  const finance = new Map<
    string,
    {
      month: string;
      stream: string;
      revenue?: number | null;
      revenue_target?: number | null;
      deferred?: number | null;
    }
  >();
  const sales = new Map<string, { month: string; stream: string; sales_target: number }>();
  const put = (month: string | null, stream: string, patch: Record<string, number | null>) => {
    if (!month) return;
    const key = `${month}|${stream}`;
    finance.set(key, { ...(finance.get(key) ?? { month, stream }), ...patch });
  };
  // The monthly table runs from row 3 to the first blank row; a second table
  // (cumulative totals) sits below it and is not read.
  const dir = rows(wb, "Dir").slice(2);
  const blank = dir.findIndex((r) =>
    [2, 3, 4, 6, 7, 8].every((c) => r[c] === null || r[c] === undefined),
  );
  for (const r of blank >= 0 ? dir.slice(0, blank) : dir) {
    put(monthOf(r[4]), "before_delivery", { revenue: num(r[2]), revenue_target: num(r[3]) });
    put(monthOf(r[8]), "after_delivery", { revenue: num(r[6]), revenue_target: num(r[7]) });
    const bdSales = monthOf(r[12]);
    if (bdSales && num(r[11]) !== null) {
      sales.set(`${bdSales}|bd`, {
        month: bdSales,
        stream: "before_delivery",
        sales_target: num(r[11])!,
      });
    }
    const adSales = monthOf(r[16]);
    if (adSales && num(r[15]) !== null) {
      sales.set(`${adSales}|ad`, {
        month: adSales,
        stream: "after_delivery",
        sales_target: num(r[15])!,
      });
    }
    put(monthOf(r[25]), "after_delivery", { deferred: num(r[24]) });
    put(monthOf(r[28]), "before_delivery", { deferred: num(r[27]) });
  }
  const financeRows = [...finance.values()].filter(
    (f) => f.revenue != null || f.revenue_target != null || f.deferred != null,
  );

  // ---- GP: month, year, revenue, COGS (stored as a positive cost), date in H
  const gp = new Map<string, { month: string; revenue: number; cogs: number }>();
  for (const r of rows(wb, "GP").slice(2)) {
    const month = monthOf(r[7]);
    const revenue = num(r[3]);
    const cogs = num(r[4]);
    if (month && revenue !== null && cogs !== null)
      gp.set(month, { month, revenue, cogs: Math.abs(cogs) });
  }

  // ---- Sheet1: studied / paid per product
  const products = new Map<
    string,
    { month: string; product: string; studied: number; paid: number }
  >();
  for (const r of rows(wb, "Sheet1").slice(1)) {
    const month = monthOf(r[1]);
    const product = typeof r[0] === "string" ? r[0].trim() : "";
    if (month && product) {
      products.set(`${month}|${product}`, {
        month,
        product,
        studied: Math.round((num(r[4]) ?? 0) * 100) / 100,
        paid: num(r[5]) ?? 0,
      });
    }
  }

  // ---- logs
  const log: { unit: string; pm?: string; kind: string; date: string }[] = [];
  for (const r of rows(wb, "Baseline&Updates").slice(2)) {
    const kind = r[2] === "Baseline" ? "baseline" : r[2] === "Updates" ? "update" : null;
    const date = dayOf(r[3]);
    if (kind && date && r[1]) log.push({ unit: String(r[1]).trim(), kind, date });
  }
  for (const r of rows(wb, "Appreciations&Escalations").slice(2)) {
    const kind =
      r[3] === "Appreciation" ? "appreciation" : r[3] === "Escalation" ? "escalation" : null;
    const date = dayOf(r[4]);
    if (kind && date && r[1]) {
      log.push({
        unit: String(r[1]).trim(),
        pm: r[2] ? String(r[2]).trim() : undefined,
        kind,
        date,
      });
    }
  }

  const steps: [string, () => PromiseLike<{ error: { message: string } | null }>][] = [
    ["monthly finance", () => supabase.from("monthly_finance").upsert(financeRows as never)],
    [
      "sales targets",
      () => supabase.from("monthly_sales_targets").upsert([...sales.values()] as never),
    ],
    ["gross profit", () => supabase.from("monthly_gross_profit").upsert([...gp.values()])],
    [
      "product counts",
      () => supabase.from("monthly_product_counts").upsert([...products.values()]),
    ],
  ];
  for (const [name, run] of steps) {
    const { error } = await run();
    if (error) {
      console.error(`${name} failed: ${error.message}`);
      process.exit(1);
    }
  }
  const { data: logged, error: logError } = await supabase.rpc("seed_case_log", { p_rows: log });
  if (logError) {
    console.error(`case log failed: ${logError.message}`);
    process.exit(1);
  }
  console.log(
    `Loaded: ${financeRows.length} stream-months of revenue/targets/deferred, ` +
      `${sales.size} sales targets, ${gp.size} gross-profit months, ${products.size} product counts, ` +
      `${logged} log entries (${log.length} in the file; 0 means already loaded).`,
  );
}

void main();

/**
 * Load a month's PM targets that were already sent outside the tool (the
 * "PM <Mon> <YYYY> Targets.xlsx" workbook), as that month's issued targets.
 *
 *   pnpm load-sent-targets[:local] -- --file "brief/data/Targets/PM Nov 2026 Targets.xlsx" --month 2026-11 [--apply]
 *
 * Every team tab ("Team 1 (Nesma)"…) is After Delivery; "BD Targets" is Before
 * Delivery. A row is matched to its case by invoice # and quote #. The target
 * stored is the increment the PM was given: "Traget Progress" − "Progress %
 * Current" (never below zero), as an admin override noted "As sent". Rows
 * with no increment are left out. Refuses a month that already has targets.
 * Without --apply it only reports.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes("--apply");
const file = arg("file");
const monthArg = arg("month");
if (!file || !monthArg || !/^\d{4}-\d{2}$/.test(monthArg)) {
  console.error('Usage: --file "<workbook>" --month YYYY-MM [--apply]');
  process.exit(1);
}
const month = `${monthArg}-01`;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

const digits = (v: unknown) => String(v ?? "").replace(/[^0-9]/g, "");
/** "95%" → 0.95; a bare number as a fraction already (0.95) or a percent (95). */
function fraction(v: unknown): number | null {
  if (typeof v === "number") return v > 1.5 ? v / 100 : v;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number.parseFloat(s.replace(/[%,]/g, ""));
  if (!Number.isFinite(n)) return null;
  return s.includes("%") || n > 1.5 ? n / 100 : n;
}

type Row = {
  tab: string;
  unit: string;
  invoice: string;
  quote: string;
  current: number;
  target: number;
};

function readRows(): Row[] {
  const wb = XLSX.read(readFileSync(file!), { dense: true });
  const out: Row[] = [];
  for (const tab of wb.SheetNames) {
    if (tab.trim().toLowerCase() === "overview") continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[tab]!, {
      header: 1,
      raw: true,
      defval: "",
    });
    const hi = rows.findIndex((r) => r.some((c) => /^unit$/i.test(String(c).trim())));
    if (hi < 0) continue;
    const head = rows[hi]!.map((c) => String(c).replace(/\s+/g, " ").trim().toLowerCase());
    const col = (re: RegExp) => head.findIndex((h) => re.test(h));
    const c = {
      unit: col(/^unit$/),
      quote: col(/^quote #/),
      invoice: col(/^invoice #/),
      current: col(/^progress % current/),
      target: col(/^traget progress|^target progress/),
    };
    if (Object.values(c).some((i) => i < 0)) {
      console.warn(`  tab "${tab}": headings not recognised, skipped`);
      continue;
    }
    for (const r of rows.slice(hi + 1)) {
      const unit = String(r[c.unit] ?? "").trim();
      const invoice = digits(r[c.invoice]);
      if (!unit || !invoice) continue;
      out.push({
        tab,
        unit,
        invoice,
        quote: digits(r[c.quote]),
        current: fraction(r[c.current]) ?? 0,
        target: fraction(r[c.target]) ?? 0,
      });
    }
  }
  return out;
}

async function main() {
  const rows = readRows();
  const { data: existing, error: monthError } = await db
    .from("target_months")
    .select("month, status")
    .eq("month", month)
    .maybeSingle();
  if (monthError) throw monthError;
  if (existing) {
    console.error(`${month} already has targets (${existing.status}). Nothing loaded.`);
    process.exitCode = 1;
    return;
  }

  const cases: {
    id: string;
    invoice_id: number;
    quotation_id: number | null;
    stream: string | null;
    amount_before_vat_egp: number | null;
    status: string;
  }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("cases")
      .select("id, invoice_id, quotation_id, stream, amount_before_vat_egp, status")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    cases.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  const unmatched: string[] = [];
  const noStream: string[] = [];
  const targets = new Map<string, Record<string, unknown>>();
  let zero = 0;
  for (const r of rows) {
    const matches = cases.filter(
      (c) =>
        String(c.invoice_id) === r.invoice &&
        (!r.quote || String(c.quotation_id ?? "") === r.quote),
    );
    if (matches.length !== 1) {
      unmatched.push(`${r.tab}: ${r.unit} invoice ${r.invoice} (${matches.length} matches)`);
      continue;
    }
    const c = matches[0]!;
    const increment = Math.max(0, Math.round((r.target - r.current) * 10000) / 10000);
    if (increment === 0) {
      zero += 1;
      continue;
    }
    const stream = c.stream ?? (/bd/i.test(r.tab) ? "before_delivery" : "after_delivery");
    if (!c.stream) noStream.push(r.unit);
    targets.set(c.id, {
      month,
      generation: 1,
      case_id: c.id,
      stream,
      amount_before_vat_egp: Number(c.amount_before_vat_egp ?? 0),
      current_poc: r.current,
      deadline_pct: 0,
      raised_pct: 0,
      override_pct: increment,
      override_note: `As sent (${file!.split(/[\\/]/).pop()})`,
    });
  }

  const list = [...targets.values()];
  const egp = (stream: string) =>
    list
      .filter((t) => t.stream === stream)
      .reduce((s, t) => s + Number(t.amount_before_vat_egp) * Number(t.override_pct), 0);
  console.log(
    `${rows.length} rows read; ${list.length} targets; ${zero} rows with no increment left out.`,
  );
  console.log(
    `After Delivery: ${list.filter((t) => t.stream === "after_delivery").length} cases, EGP ${Math.round(egp("after_delivery")).toLocaleString("en-GB")} before VAT.`,
  );
  console.log(
    `Before Delivery: ${list.filter((t) => t.stream === "before_delivery").length} cases, EGP ${Math.round(egp("before_delivery")).toLocaleString("en-GB")} before VAT.`,
  );
  if (unmatched.length) console.log(`Not matched to one case: ${unmatched.join("; ")}`);
  if (noStream.length)
    console.log(`Stream taken from the tab (blank on the case): ${noStream.join(", ")}`);
  if (!APPLY) {
    console.log("Dry run: nothing written. Add --apply to load.");
    return;
  }

  const now = new Date().toISOString();
  const { error: insertMonth } = await db.from("target_months").insert({
    month,
    status: "issued",
    generation: 1,
    generated_at: now,
    issued_at: now,
  });
  if (insertMonth) throw insertMonth;
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await db.from("case_targets").insert(list.slice(i, i + 500));
    if (error) throw error;
  }
  console.log(`Loaded ${list.length} targets for ${month}, issued.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

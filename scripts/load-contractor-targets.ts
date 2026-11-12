/**
 * Load a month's contractor targets that were already sent (the "RSC … <Mon>
 * <YYYY> AD/BD Targets.xlsx" workbooks), as that month's issued contractor
 * targets (docs/SPEC.md thing 18, DECISIONS 0028).
 *
 *   pnpm load-contractor-targets[:local] -- --month 2026-11 [--apply] <file> <file> …
 *
 * Each workbook's first tab is read. A row is matched to its agreement by the
 * agreement serial ("Agreement", e.g. 3533 or "OD (337)") and quotation; a BD
 * file looks in the RE system. For every matched row:
 *   - the agreement's site engineer = "Contractor PM" (without "Eng.");
 *   - its starting progress = "Progress % Current" (or "Current");
 *   - its target = "Traget Progress" (or "Target" where that is the %).
 * Refuses a month that already has contractor targets. Without --apply it
 * only reports.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";

const args = process.argv.slice(2).filter((a) => a !== "--");
const APPLY = args.includes("--apply");
const mi = args.indexOf("--month");
const monthArg = mi >= 0 ? args[mi + 1] : undefined;
const files = args.filter((a, i) => !a.startsWith("--") && i !== mi + 1);
if (!monthArg || !/^\d{4}-\d{2}$/.test(monthArg) || files.length === 0) {
  console.error("Usage: --month YYYY-MM [--apply] <workbook> …");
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
function fraction(v: unknown): number | null {
  if (typeof v === "number") return v > 1.5 ? v / 100 : v;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number.parseFloat(s.replace(/[%,]/g, ""));
  if (!Number.isFinite(n)) return null;
  return s.includes("%") || n > 1.5 ? n / 100 : n;
}
const engineer = (v: unknown) =>
  String(v ?? "")
    .replace(/^\s*eng\.?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    // "Hany anwar" and "Hany Anwar" are one person
    .replace(/(^|\s)(\S)/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase());

type Row = {
  file: string;
  bd: boolean;
  unit: string;
  serial: string;
  quote: string;
  engineer: string;
  current: number;
  target: number;
};

function readFile(file: string): Row[] {
  const wb = XLSX.read(readFileSync(file), { dense: true });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]!]!, {
    header: 1,
    raw: true,
    defval: "",
  });
  const hi = rows.findIndex((r) => r.some((c) => /^unit$/i.test(String(c).trim())));
  const head = rows[hi]!.map((c) => String(c).replace(/\s+/g, " ").trim().toLowerCase());
  const col = (...res: RegExp[]) => {
    for (const re of res) {
      const i = head.findIndex((h) => re.test(h));
      if (i >= 0) return i;
    }
    return -1;
  };
  const c = {
    unit: col(/^unit$/),
    quote: col(/^quotation$/),
    serial: col(/^agreement$/),
    engineer: col(/^contractor pm$/),
    current: col(/^progress % current$/, /^current$/),
    target: col(/^traget progress$/, /^target progress$/, /^target$/),
  };
  if (Object.values(c).some((i) => i < 0)) throw new Error(`${file}: headings not recognised`);
  const name = file.split(/[\\/]/).pop()!;
  const out: Row[] = [];
  for (const r of rows.slice(hi + 1)) {
    const serial = digits(r[c.serial]);
    const quote = digits(r[c.quote]);
    if (!serial || !quote) continue;
    out.push({
      file: name,
      bd: /\bBD\b/.test(name),
      unit: String(r[c.unit] ?? "").trim(),
      serial,
      quote,
      engineer: engineer(r[c.engineer]),
      current: fraction(r[c.current]) ?? 0,
      target: fraction(r[c.target]) ?? 0,
    });
  }
  return out;
}

async function main() {
  const rows = files.flatMap(readFile);
  const { data: existing, error: me } = await db
    .from("contractor_target_months")
    .select("status")
    .eq("month", month)
    .maybeSingle();
  if (me) throw me;
  if (existing) {
    console.error(`${month} already has contractor targets (${existing.status}). Nothing loaded.`);
    process.exitCode = 1;
    return;
  }

  type Agr = {
    id: string;
    finance_system: string;
    subcontract_serial: string | null;
    quotation_id: number | null;
    case_id: string | null;
    subcontractor: string | null;
    total: number | null;
    currency: string | null;
    rate: number | null;
  };
  const agreements: Agr[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("agreements")
      .select(
        "id, finance_system, subcontract_serial, quotation_id, case_id, subcontractor, total, currency, rate",
      )
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    agreements.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const value = (a: Agr) =>
    Number(a.total ?? 0) *
    (["EGP", "LE"].includes((a.currency ?? "EGP").toUpperCase()) ? 1 : Number(a.rate ?? 1));

  const unmatched: string[] = [];
  const progress = new Map<string, Record<string, unknown>>();
  const engineers = new Map<string, string>();
  const targets = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const m = agreements.filter(
      (a) =>
        digits(a.subcontract_serial) === r.serial &&
        String(a.quotation_id ?? "") === r.quote &&
        (!r.bd || a.finance_system === "RE"),
    );
    if (m.length !== 1 || !m[0]!.case_id) {
      unmatched.push(`${r.file}: ${r.unit} agreement ${r.serial} (${m.length} matches)`);
      continue;
    }
    const a = m[0]!;
    progress.set(a.id, {
      agreement_id: a.id,
      poc: Math.min(1, Math.max(0, r.current)),
      note: `Starting progress (${r.file})`,
    });
    if (r.engineer) engineers.set(a.id, r.engineer);
    const target = Math.min(1, Math.max(r.current, r.target));
    if (target > r.current + 0.00001) {
      targets.set(a.id, {
        month,
        generation: 1,
        agreement_id: a.id,
        case_id: a.case_id,
        contractor: a.subcontractor,
        site_engineer: r.engineer || null,
        value_egp: value(a),
        current_poc: r.current,
        proposal_pct: target,
        override_note: `As sent (${r.file})`,
      });
    }
  }

  const list = [...targets.values()];
  const egp = list.reduce(
    (s, t) => s + (Number(t.proposal_pct) - Number(t.current_poc)) * Number(t.value_egp),
    0,
  );
  console.log(
    `${rows.length} rows read; ${progress.size} agreements matched; ${engineers.size} site engineers set; ` +
      `${list.length} targets, EGP ${Math.round(egp).toLocaleString("en-GB")}.`,
  );
  if (unmatched.length) console.log(`Not matched: ${unmatched.join("; ")}`);
  if (!APPLY) {
    console.log("Dry run: nothing written. Add --apply to load.");
    return;
  }

  for (const [id, name] of engineers) {
    const { error } = await db.from("agreements").update({ site_engineer: name }).eq("id", id);
    if (error) throw error;
  }
  const prog = [...progress.values()];
  for (let i = 0; i < prog.length; i += 500) {
    const { error } = await db.from("agreement_progress").insert(prog.slice(i, i + 500));
    if (error) throw error;
  }
  const now = new Date().toISOString();
  const { error: monthError } = await db
    .from("contractor_target_months")
    .insert({ month, status: "issued", generation: 1, generated_at: now, issued_at: now });
  if (monthError) throw monthError;
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await db.from("contractor_targets").insert(list.slice(i, i + 500));
    if (error) throw error;
  }
  console.log(`Loaded ${list.length} contractor targets for ${month}, issued.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

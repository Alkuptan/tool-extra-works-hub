/**
 * Fill the register from OLD After Delivery planning workbooks, newest first:
 *
 *   pnpm load-old-sheets[:local] -- --newer "<final AD workbook>" \
 *        --book 2025="<file>" --book 2024="<file>" --book 2024-03="<file>" [--apply] [--list]
 *
 * An invoice is taken from the newest workbook that lists it: `--newer` names
 * workbooks already applied with load-sheet-update (their invoices are left
 * out), and each --book leaves out what an earlier --book covered.
 *
 * Without --apply it only reports. The rules live in the database (0033
 * apply_old_sheet): old data fills what is empty and never replaces a value;
 * it only closes cases, never reopens them; progress and PMs are dated in the
 * past. After applying, the legacy rule (the admin's two dates) is re-applied;
 * notes are kept by a separate script, load-sheet-notes. Uses the service key: run from the owner's machine or session only.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import {
  OLD_BOOKS,
  cleanHeading,
  toOldRow,
  type OldBookKind,
  type OldSheetRow,
} from "./old-sheet-rows";
import { pickBook } from "./sheet-update-rows";

const args = process.argv.slice(2);
const all = (name: string) =>
  args.flatMap((a, i) => (a === `--${name}` && args[i + 1] ? [args[i + 1]!] : []));
const APPLY = args.includes("--apply");
const LIST = args.includes("--list");
const books = all("book").map((spec) => {
  const [kind, ...rest] = spec.split("=");
  if (!kind || !(kind in OLD_BOOKS) || rest.length === 0) {
    console.error(`--book takes <${Object.keys(OLD_BOOKS).join("|")}>=<file>; got "${spec}".`);
    process.exit(1);
  }
  return { kind: kind as OldBookKind, file: rest.join("=") };
});
if (books.length === 0) {
  console.error('Usage: --book 2025="<file>" [--book 2024="<file>"] [--newer "<file>"] [--apply]');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

const digits = (value: unknown) => String(value ?? "").replace(/[^0-9]/g, "");

function sheetRows(file: string, tabName: string, headerRow: number) {
  const wb = XLSX.read(readFileSync(file), { cellDates: true });
  const tab = wb.SheetNames.find((name) => name.trim() === tabName);
  if (!tab) throw new Error(`${file}: no "${tabName}" tab.`);
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[tab]!, {
    defval: null,
    range: headerRow,
  });
}

/** Every zone the register uses (lower case → its most common spelling). */
async function knownZones(): Promise<Map<string, string>> {
  const counts = new Map<string, Map<string, number>>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("cases")
      .select("zone")
      .not("zone", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data ?? []) {
      const zone = String(row.zone ?? "").trim();
      if (!zone) continue;
      const spellings = counts.get(zone.toLowerCase()) ?? new Map<string, number>();
      spellings.set(zone, (spellings.get(zone) ?? 0) + 1);
      counts.set(zone.toLowerCase(), spellings);
    }
    if (!data || data.length < 1000) break;
  }
  return new Map(
    [...counts].map(([key, spellings]) => [key, [...spellings].sort((a, b) => b[1] - a[1])[0]![0]]),
  );
}

async function main() {
  const seen = new Set<string>();
  for (const file of all("newer")) {
    const wb = XLSX.read(readFileSync(file), {
      cellDates: true,
      sheets: ["Main ", "Main", "Planning"],
    });
    const book = pickBook(wb.SheetNames.filter((name) => wb.Sheets[name]));
    if (!book || book.system !== "GS") throw new Error(`${file}: not an After Delivery workbook.`);
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[book.tab]!, {
      defval: null,
      range: book.headerRow,
    });
    for (const r of rows) {
      const key = Object.keys(r).find((k) => cleanHeading(k) === "Invoice #");
      const invoice = key ? digits(r[key]) : "";
      if (invoice) seen.add(invoice);
    }
    console.log(`Newer workbook ${file.split(/[\\/]/).pop()}: ${seen.size} invoices left out.`);
  }
  const zones = await knownZones();
  const today = new Date().toISOString().slice(0, 10);

  for (const { kind, file } of books) {
    const book = OLD_BOOKS[kind];
    const rows: OldSheetRow[] = [];
    let covered = 0;
    for (const raw of sheetRows(file, book.tab, book.headerRow)) {
      const row = toOldRow(raw, book, zones);
      if (!row) continue;
      if (seen.has(row.invoice_id)) {
        covered += 1;
        continue;
      }
      seen.add(row.invoice_id);
      rows.push(row);
    }
    console.log(
      `\n== ${book.label} (${file.split(/[\\/]/).pop()}): ${rows.length} invoices taken, ${covered} already in a newer workbook. ${APPLY ? "APPLYING." : "Report only."}`,
    );
    const note = `From the old planning sheet ${book.label} (${file.split(/[\\/]/).pop()}), loaded ${today}`;
    const changes: { case: string; field: string; old: string | null; new: string }[] = [];
    const skipped: { invoice: string; why: string }[] = [];
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await db.rpc("apply_old_sheet", {
        p_system: "GS",
        p_rows: rows.slice(i, i + 200),
        p_note: note,
        p_apply: APPLY,
      });
      if (error) throw error;
      const out = data as { changes: typeof changes; skipped: typeof skipped };
      changes.push(...out.changes);
      skipped.push(...out.skipped);
    }
    const byField = new Map<string, number>();
    for (const c of changes) byField.set(c.field, (byField.get(c.field) ?? 0) + 1);
    console.log(`${changes.length} changes ${APPLY ? "made" : "would be made"}:`);
    for (const [field, n] of [...byField].sort((a, b) => b[1] - a[1]))
      console.log(`  ${field}: ${n}`);
    if (LIST)
      for (const c of changes) console.log(`  ${c.case}  ${c.field}: ${c.old ?? "—"} => ${c.new}`);
    const why = new Map<string, number>();
    for (const s of skipped) why.set(s.why, (why.get(s.why) ?? 0) + 1);
    console.log(`${skipped.length} left alone:`);
    for (const [reason, n] of [...why].sort((a, b) => b[1] - a[1]))
      console.log(`  ${n} × ${reason}`);
  }

  // The legacy tag follows the admin's two dates: re-apply them now the data is in.
  if (APPLY) {
    const { data: settings, error: readError } = await db
      .from("app_settings")
      .select("key, value")
      .in("key", ["legacy_finished_before", "legacy_paid_before"]);
    if (readError) throw readError;
    const date = (key: string) => String(settings?.find((s) => s.key === key)?.value ?? "");
    const { data, error } = await db.rpc("apply_legacy_rule", {
      p_finished_before: date("legacy_finished_before"),
      p_paid_before: date("legacy_paid_before"),
      p_note: `After loading the old planning sheets, ${today}`,
    });
    if (error) throw error;
    console.log(
      `\nLegacy rule (finished before ${date("legacy_finished_before")}, or no finish date and paid before ${date("legacy_paid_before")}):`,
      JSON.stringify(data),
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

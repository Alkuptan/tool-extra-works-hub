/**
 * Bring the latest figures of a planning workbook into the register:
 *  - After Delivery ("Planning Extra Worls (AD).xlsm", the "Main" tab) for the
 *    Gouna Services cases it lists;
 *  - Before Delivery ("Planning Extra Works (BD).xlsx", the "Planning" tab,
 *    headings on its third row) for the OD Real Estate cases it lists.
 * Which one is told from the tabs the workbook has.
 *
 *   pnpm load-sheet-update[:local] -- --file "<workbook>" [--apply]
 *
 * Without --apply it only reports what would change. The rules live in the
 * database (0026 / 0032 apply_sheet_update_for): a blank never wipes a stored value,
 * progress only goes up, a PM is set only on a case nobody holds, Hold is
 * never entered or left, and every change lands in the change history.
 * Unit codes, money and notes are not taken from the sheet.
 *
 * Uses the service key, so it bypasses RLS — run it from the owner's machine
 * or session only, never from the deployed app.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { pickBook, toRow, type SheetRow } from "./sheet-update-rows";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes("--apply");
const file = arg("file");
if (!file) {
  console.error('Usage: --file "<workbook>" [--apply]');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const db = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

async function main() {
  const wb = XLSX.read(readFileSync(file!), {
    cellDates: true,
    sheets: ["Main ", "Main", "Planning"],
  });
  const book = pickBook(wb.SheetNames.filter((name) => wb.Sheets[name]));
  if (!book)
    throw new Error('The workbook has neither a "Main" tab (AD) nor a "Planning" tab (BD).');
  const ws = wb.Sheets[book.tab]!;
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: null,
    range: book.headerRow,
  });
  console.log(`${book.label} workbook, tab "${book.tab.trim()}".`);
  // headings carry stray spaces ("Progress % Current ")
  const rows = raw
    .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v])))
    .map(toRow)
    .filter((r): r is SheetRow => r !== null);
  console.log(
    `${rows.length} rows with an invoice number. ${APPLY ? "APPLYING." : "Report only."}`,
  );

  const note = `From the planning sheet (${file!.split(/[\\/]/).pop()}), ${new Date().toISOString().slice(0, 10)}`;
  const changes: { case: string; field: string; old: string | null; new: string }[] = [];
  const skipped: { invoice: string; why: string }[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await db.rpc("apply_sheet_update_for", {
      p_system: book.system,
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
  console.log(`\n${changes.length} changes ${APPLY ? "made" : "would be made"}:`);
  for (const [field, n] of [...byField].sort((a, b) => b[1] - a[1]))
    console.log(`  ${field}: ${n}`);
  if (args.includes("--list")) {
    for (const c of changes) console.log(`  ${c.case}  ${c.field}: ${c.old ?? "—"} => ${c.new}`);
  }
  console.log(`\n${skipped.length} left alone:`);
  for (const s of skipped) console.log(`  invoice ${s.invoice}: ${s.why}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

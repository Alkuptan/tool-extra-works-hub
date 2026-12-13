/**
 * Bring the latest figures of a planning workbook into the register:
 *  - After Delivery ("Planning Extra Worls (AD).xlsm", the "Main" tab) for the
 *    Gouna Services cases it lists;
 *  - Before Delivery ("Planning Extra Works (BD).xlsx", the "Planning" tab,
 *    headings on its third row) for the OD Real Estate cases it lists.
 * Which one is told from the tabs the workbook has.
 *
 *   pnpm load-sheet-update[:local] -- --file "<workbook>" [--apply] [--reassign-pms]
 *
 * Without --apply it only reports what would change. The rules live in the
 * database (0026 / 0032 apply_sheet_update_for): a blank never wipes a stored value,
 * progress only goes up, a PM is set only on a case nobody holds, Hold is
 * never entered or left, and every change lands in the change history.
 * Unit codes, money and notes are not taken from the sheet. The client's name
 * and email are taken only where the case has none (0068
 * fill_client_from_sheet).
 *
 * With --reassign-pms it does one thing instead: brings the PMs of OPEN cases
 * in line with the sheet (0034 reassign_from_sheet), handing a case over where
 * the sheet names someone else. Where a cell names two people ("A / B"), A is
 * the PM and B the former PM. Only
 * when the owner asks for it: the normal run never replaces a PM.
 *
 * Uses the service key, so it bypasses RLS — run it from the owner's machine
 * or session only, never from the deployed app.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { pickBook, sheetPmNames, toRow, type SheetRow } from "./sheet-update-rows";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes("--apply");
const REASSIGN = args.includes("--reassign-pms");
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

  if (REASSIGN) {
    const wanted = raw
      .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v])))
      .map((r) => ({
        invoice_id: String(r["Invoice #"] ?? "").replace(/[^0-9]/g, ""),
        // "A / B" is the PM, then the former PM (the owner, 2026-12-04): only A holds the case
        pm_names: sheetPmNames(r["Assigned PM"]).slice(0, 1),
      }))
      .filter((r) => r.invoice_id && r.pm_names.length > 0);
    const note = `PM as in the planning sheet (${file!.split(/[\\/]/).pop()}), ${new Date().toISOString().slice(0, 10)}`;
    const moves: { case: string; unit: string | null; old: string; new: string }[] = [];
    const left: { invoice: string; why: string }[] = [];
    for (let i = 0; i < wanted.length; i += 200) {
      const { data, error } = await db.rpc("reassign_from_sheet", {
        p_system: book.system,
        p_rows: wanted.slice(i, i + 200),
        p_note: note,
        p_apply: APPLY,
      });
      if (error) throw error;
      const out = data as { changes: typeof moves; skipped: typeof left };
      moves.push(...out.changes);
      left.push(...out.skipped);
    }
    const byMove = new Map<string, number>();
    for (const m of moves) {
      const key = `${m.old}  →  ${m.new}`;
      byMove.set(key, (byMove.get(key) ?? 0) + 1);
    }
    console.log(`${moves.length} open cases ${APPLY ? "re-assigned" : "would be re-assigned"}:`);
    for (const [move, n] of [...byMove].sort((a, b) => b[1] - a[1]))
      console.log(`  ${n} × ${move}`);
    if (args.includes("--list")) {
      for (const m of moves) console.log(`  ${m.case}  ${m.unit ?? ""}: ${m.old} => ${m.new}`);
    }
    console.log(`${left.length} left alone:`);
    for (const s of left) console.log(`  invoice ${s.invoice}: ${s.why}`);
    return;
  }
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

  // the client, only where the case has none
  const clients = rows
    .filter((r) => r.client_name || r.client_email)
    .map((r) => ({
      invoice_id: r.invoice_id,
      client_name: r.client_name,
      client_email: r.client_email,
    }));
  const filled: { case: string; field: string }[] = [];
  for (let i = 0; i < clients.length; i += 200) {
    const { data, error } = await db.rpc("fill_client_from_sheet", {
      p_system: book.system,
      p_rows: clients.slice(i, i + 200),
      p_note: note,
      p_apply: APPLY,
    });
    if (error) throw error;
    filled.push(...(data as { changes: typeof filled }).changes);
  }
  const names = filled.filter((c) => c.field === "client_name").length;
  console.log(
    `\nClient ${APPLY ? "filled" : "would be filled"} where the case has none: ${names} names, ${filled.length - names} emails.`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

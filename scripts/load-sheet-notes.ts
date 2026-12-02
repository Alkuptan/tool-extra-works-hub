/**
 * Keep the notes of every planning workbook on the cases they belong to:
 *
 *   pnpm load-sheet-notes[:local] -- --book 2024-03="<file>" --book 2024="<file>" \
 *        --book 2025="<file>" --book ad="<file>" --book bd="<file>" [--apply]
 *
 * Unlike the figures, notes are taken from EVERY workbook that lists a case,
 * oldest first, so a case's notes read in the order they were written. The
 * rule lives in the database (0033 append_sheet_notes): a note is added under
 * what the case has, labelled with its workbook, unless the case already
 * holds those words. Nothing is removed. Without --apply it only reports.
 * Uses the service key: run from the owner's machine or session only.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { NOTES_BOOKS, NOTES_ORDER, toNoteRow, type NotesBookKind } from "./old-sheet-rows";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const books = args
  .flatMap((a, i) => (a === "--book" && args[i + 1] ? [args[i + 1]!] : []))
  .map((spec) => {
    const [kind, ...rest] = spec.split("=");
    if (!kind || !(kind in NOTES_BOOKS) || rest.length === 0) {
      console.error(`--book takes <${Object.keys(NOTES_BOOKS).join("|")}>=<file>; got "${spec}".`);
      process.exit(1);
    }
    return { kind: kind as NotesBookKind, file: rest.join("=") };
  });
if (books.length === 0) {
  console.error('Usage: --book 2024="<file>" [--book ad="<file>"] [--book bd="<file>"] [--apply]');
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
  // oldest first, whatever order they were given in
  books.sort((a, b) => NOTES_ORDER.indexOf(a.kind) - NOTES_ORDER.indexOf(b.kind));
  const today = new Date().toISOString().slice(0, 10);
  for (const { kind, file } of books) {
    const book = NOTES_BOOKS[kind];
    const wb = XLSX.read(readFileSync(file), { cellDates: true });
    const tab = wb.SheetNames.find((name) => name.trim() === book.tab);
    if (!tab) throw new Error(`${file}: no "${book.tab}" tab.`);
    const rows = XLSX.utils
      .sheet_to_json<Record<string, unknown>>(wb.Sheets[tab]!, {
        defval: null,
        range: book.headerRow,
      })
      .map(toNoteRow)
      .filter((r) => r !== null);
    const totals = { added: 0, already_there: 0, not_in_register: 0 };
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await db.rpc("append_sheet_notes", {
        p_system: book.system,
        p_rows: rows.slice(i, i + 200),
        p_label: book.label,
        p_note: `Notes kept from the planning sheet ${book.label} (${file.split(/[\\/]/).pop()}), ${today}`,
        p_apply: APPLY,
      });
      if (error) throw error;
      const out = data as typeof totals;
      totals.added += out.added;
      totals.already_there += out.already_there;
      totals.not_in_register += out.not_in_register;
    }
    console.log(
      `${book.label}: ${rows.length} rows with a note; ${totals.added} ${APPLY ? "added" : "would be added"}, ${totals.already_there} already on the case, ${totals.not_in_register} not in the register.`,
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

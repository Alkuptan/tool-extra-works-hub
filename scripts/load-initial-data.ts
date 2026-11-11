/**
 * One-time load of the prepared data in brief/data into the database.
 *
 *   local:  pnpm load-data:local
 *   cloud:  pnpm load-data            (reads .env.production.local)
 *
 * It reads each CSV and sends it in chunks to the seed_* functions of
 * migration 0008, which do the mapping and can be re-run safely: rows that
 * are already there are skipped. Nothing is ever deleted or overwritten.
 *
 * Uses the service key, so it bypasses RLS — run it from your own machine
 * only, never from the deployed app. The data holds client names and money:
 * brief/data is in .gitignore and must stay there.
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY in the env file.");
  process.exit(1);
}

const dir = join(process.cwd(), "brief", "data");
const supabase = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const header = rows.shift() ?? [];
  return rows
    .filter((cells) => cells.some((cell) => cell !== ""))
    .map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])));
}

// Order matters: cases before the things that point at them.
const STEPS = [
  { file: "units.csv", fn: "seed_units", chunk: 1000 },
  { file: "project_managers.csv", fn: "seed_project_managers", chunk: 1000 },
  { file: "cases.csv", fn: "seed_cases", chunk: 500 },
  { file: "agreements.csv", fn: "seed_agreements", chunk: 1000 },
  { file: "assignments.csv", fn: "seed_assignments", chunk: 1000 },
  { file: "poc_history_2026.csv", fn: "seed_poc", chunk: 1000 },
  // Planned dates typed in the AD workbook (plan 002). Optional: skipped if absent.
  { file: "schedule_overrides.csv", fn: "seed_schedule_overrides", chunk: 500, optional: true },
] as const;

async function main() {
  for (const step of STEPS) {
    const path = join(dir, step.file);
    if (!existsSync(path) && !("optional" in step)) {
      console.error(`Missing ${path}. Copy the build package's data folder to brief/data first.`);
      process.exit(1);
    }
  }
  console.log(`Loading into ${url}`);
  for (const step of STEPS) {
    if (!existsSync(join(dir, step.file))) {
      console.log(`${step.file}: not present, skipped.`);
      continue;
    }
    const rows = parseCsv(readFileSync(join(dir, step.file), "utf8"));
    let inserted = 0;
    for (let start = 0; start < rows.length; start += step.chunk) {
      const { data, error } = await supabase.rpc(step.fn, {
        p_rows: rows.slice(start, start + step.chunk),
      });
      if (error) {
        console.error(`\n${step.file} failed at row ${start + 1}: ${error.message}`);
        console.error("Nothing already loaded is lost. Fix the cause and run the script again.");
        process.exit(1);
      }
      inserted += Number(data ?? 0);
      process.stdout.write(
        `\r${step.file}: ${Math.min(start + step.chunk, rows.length)} / ${rows.length}`,
      );
    }
    console.log(`\r${step.file}: ${rows.length} rows read, ${inserted} added.            `);
  }

  const { count: cases } = await supabase.from("cases").select("*", { count: "exact", head: true });
  const { count: agreements } = await supabase
    .from("agreements")
    .select("*", { count: "exact", head: true });
  const { count: units } = await supabase.from("units").select("*", { count: "exact", head: true });
  console.log(`\nIn the database now: ${cases} cases, ${agreements} agreements, ${units} units.`);
  console.log("Expected from the build package: 12,160 cases, 15,785 agreements, 5,919 units.");
}

// Run only when executed directly, so the CSV reader can be unit-tested.
if (process.argv[1]?.endsWith("load-initial-data.ts")) {
  void main();
}

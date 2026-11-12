/**
 * The daily file (docs/SPEC.md → thing 19): downloads each table through a
 * data feed link and writes one Excel workbook, a sheet per table, into a
 * shared (synced) folder, for teams that read a file rather than a link.
 *
 *   pnpm export-feeds
 *
 * Reads `.env.feeds` (never committed):
 *   FEED_BASE_URL   e.g. https://tool-extra-works-hub.pmoteam.workers.dev
 *   FEED_KEY        the key of a link made on the Data feeds screen
 *   FEED_FOLDER     the synced shared folder to write into
 *   FEED_FILE       optional, default "Extra Works Hub data.xlsx"
 *
 * Writes to a temporary name first and then replaces the file, so a team
 * never reads a half-written workbook. Run daily by a Windows scheduled task
 * on a PC where the folder syncs.
 */
import { renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";

const base = process.env.FEED_BASE_URL?.replace(/\/$/, "");
const key = process.env.FEED_KEY;
const folder = process.env.FEED_FOLDER;
const fileName = process.env.FEED_FILE || "Extra Works Hub data.xlsx";
if (!base || !key || !folder) {
  console.error("Missing FEED_BASE_URL, FEED_KEY or FEED_FOLDER in .env.feeds.");
  process.exit(1);
}

const TABLES = [
  ["cases", "Cases"],
  ["pm-targets", "PM targets"],
  ["contractor-targets", "Contractor targets"],
  ["units", "Units"],
  ["monthly-figures", "Monthly figures"],
  ["product-counts", "Product counts"],
] as const;

type Kind = "date" | "number" | "text";

/** A column's type from its name (the feed's headings are fixed). */
function kindOf(name: string): Kind {
  if (
    /(^|_)(date|month|on|start|finish|contractual|planned)$|_at$|week_start|_start$|_end$/.test(
      name,
    )
  ) {
    return "date";
  }
  if (
    /(_egp|_poc|poc_current|_today|_points|_pct|progress|^value|days|area|period|^studied$|^paid$|_target$|^revenue|^deferred$|cogs|^invoice_id$|^quotation_id$)/.test(
      name,
    )
  ) {
    return "number";
  }
  return "text";
}

function typedCell(value: string, kind: Kind): string | number | Date | null {
  if (value === "") return null;
  if (kind === "number") {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  if (kind === "date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00Z`);
  }
  return value;
}

async function main() {
  const wb = XLSX.utils.book_new();
  const done: string[] = [];
  for (const [path, sheet] of TABLES) {
    const res = await fetch(`${base}/api/feeds/${path}.csv?key=${key}`);
    if (res.status === 404 && (path === "monthly-figures" || path === "product-counts")) {
      continue; // the link was made without finance figures
    }
    if (!res.ok) throw new Error(`${sheet}: ${res.status} ${await res.text()}`);
    const csv = (await res.text()).replace(/^﻿/, "");
    // Read everything as text, then type each column by its name, so codes
    // like "0101" keep their zeros and dates stay dates.
    const rows = XLSX.utils.sheet_to_json<string[]>(
      XLSX.read(csv, { type: "string", raw: true, dense: true }).Sheets.Sheet1!,
      { header: 1, raw: true, defval: "" },
    );
    const header = rows[0] ?? [];
    const kinds = header.map(kindOf);
    const typed = [
      header,
      ...rows.slice(1).map((r) => r.map((cell, i) => typedCell(String(cell ?? ""), kinds[i]!))),
    ];
    const ws = XLSX.utils.aoa_to_sheet(typed, { cellDates: true, dateNF: "yyyy-mm-dd" });
    XLSX.utils.book_append_sheet(wb, ws, sheet);
    done.push(`${sheet}: ${csv.split("\n").length - 1} rows`);
  }
  const stamp = new Date().toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([["Updated (El Gouna time)", stamp], ...done.map((d) => [d])]),
    "Updated",
  );
  const target = join(folder!, fileName);
  const temp = join(folder!, `~${Date.now()}-${fileName}`);
  writeFileSync(temp, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
  renameSync(temp, target);
  console.log(`${stamp}: wrote ${target} (${done.join("; ")})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

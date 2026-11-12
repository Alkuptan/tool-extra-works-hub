/**
 * The daily file (docs/SPEC.md → thing 19): downloads each table through a
 * data feed link and writes one Excel workbook, a sheet per table, into a
 * shared (synced) folder, for teams that read a file rather than a link.
 * The same workbook as the "Download workbook now" button
 * (src/features/data-feeds/workbook.ts).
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
 * never reads a half-written workbook.
 */
import { renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { WORKBOOK_TABLES, buildWorkbook } from "../src/features/data-feeds/workbook";

const base = process.env.FEED_BASE_URL?.replace(/\/$/, "");
const key = process.env.FEED_KEY;
const folder = process.env.FEED_FOLDER;
const fileName = process.env.FEED_FILE || "Extra Works Hub data.xlsx";
if (!base || !key || !folder) {
  console.error("Missing FEED_BASE_URL, FEED_KEY or FEED_FOLDER in .env.feeds.");
  process.exit(1);
}

async function main() {
  const tables: { sheet: string; csv: string }[] = [];
  for (const [path, sheet] of WORKBOOK_TABLES) {
    const res = await fetch(`${base}/api/feeds/${path}.csv?key=${key}`);
    if (res.status === 404 && (path === "monthly-figures" || path === "product-counts")) {
      continue; // the link was made without finance figures
    }
    if (!res.ok) throw new Error(`${sheet}: ${res.status} ${await res.text()}`);
    tables.push({ sheet, csv: await res.text() });
  }
  const stamp = new Date().toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
  const wb = buildWorkbook(XLSX, tables, stamp);
  const target = join(folder!, fileName);
  const temp = join(folder!, `~${Date.now()}-${fileName}`);
  writeFileSync(temp, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
  renameSync(temp, target);
  console.log(`${stamp}: wrote ${target} (${tables.map((t) => t.sheet).join(", ")})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

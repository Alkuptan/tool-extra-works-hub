/**
 * The data feed tables as one Excel workbook, a sheet per table — the same
 * file from the "Download workbook now" button and the daily script
 * (docs/SPEC.md thing 19). Pure: it is given SheetJS, so the browser loads
 * the library only on a click and the script passes its own copy.
 */
import type * as XLSXType from "xlsx";

type XLSX = typeof XLSXType;

/** The feed tables, in sheet order: the link path and the sheet name. */
export const WORKBOOK_TABLES = [
  ["cases", "Cases"],
  ["pm-targets", "PM targets"],
  ["contractor-targets", "Contractor targets"],
  ["units", "Units"],
  ["monthly-figures", "Monthly figures"],
  ["product-counts", "Product counts"],
] as const;

/**
 * The history the feed tables leave out, for the admin's "Download a full
 * copy": the link path and the sheet name (0029 admin_backup_csv_raw).
 */
export const FULL_COPY_TABLES = [
  ["case-extras", "Case details"],
  ["progress", "Progress history"],
  ["assignments", "Assignments"],
  ["changes", "Changes by hand"],
  ["unit-log", "Updates and feedback"],
  ["requests", "Requests"],
  ["holds", "Holds"],
  ["agreements", "Agreements"],
  ["people", "PMs and teams"],
  ["unit-clients", "Unit clients"],
  ["saved-invoices", "Saved invoices"],
  ["saved-invoice-lines", "Saved invoice lines"],
] as const;

type Kind = "date" | "number" | "text";

/** A column's type from its name (the feeds' headings are fixed). */
export function kindOf(name: string): Kind {
  if (
    /(^|_)(date|month|on|start|finish|contractual|planned)$|_at$|week_start|_start$|_end$/.test(
      name,
    )
  ) {
    return "date";
  }
  if (
    /(_egp|^lines_|_poc|poc_current|_today|_points|_pct|progress|^value|days|area|period|^studied$|^paid$|_target$|^revenue|^deferred$|cogs|^invoice_id$|^quotation_id$)/.test(
      name,
    )
  ) {
    return "number";
  }
  return "text";
}

/** One cell typed for Excel: codes keep their zeros, dates stay dates. */
export function typedCell(value: string, kind: Kind): string | number | Date | null {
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

/** The workbook from each table's CSV, plus an "Updated" sheet. */
export function buildWorkbook(
  XLSX: XLSX,
  tables: { sheet: string; csv: string }[],
  updated: string,
): XLSXType.WorkBook {
  const wb = XLSX.utils.book_new();
  const counts: string[][] = [];
  for (const { sheet, csv } of tables) {
    const rows = XLSX.utils.sheet_to_json<string[]>(
      XLSX.read(csv.replace(/^﻿/, ""), { type: "string", raw: true, dense: true }).Sheets.Sheet1!,
      { header: 1, raw: true, defval: "" },
    );
    const header = rows[0] ?? [];
    const kinds = header.map(kindOf);
    const typed = [
      header,
      ...rows.slice(1).map((r) => r.map((cell, i) => typedCell(String(cell ?? ""), kinds[i]!))),
    ];
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet(typed, { cellDates: true, dateNF: "yyyy-mm-dd" }),
      sheet,
    );
    counts.push([`${sheet}: ${Math.max(0, rows.length - 1)} rows`]);
  }
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([["Updated (El Gouna time)", updated], ...counts]),
    "Updated",
  );
  return wb;
}

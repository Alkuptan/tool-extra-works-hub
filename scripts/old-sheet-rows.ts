/**
 * Reading the OLD After Delivery planning workbooks (used by
 * load-old-sheets.ts; no side effects, so it can be unit-tested).
 *
 * Three layouts are known. Each row becomes the same shape the live sheet
 * update uses, plus `as_of`: the day the row's figures are dated (its actual
 * finish when it has one, otherwise the day the workbook was last kept).
 */
import { isoDate, toRow, type SheetRow } from "./sheet-update-rows";

export type OldBookKind = "2025" | "2024" | "2024-03";

export type OldBook = {
  label: string;
  tab: string;
  /** Zero-based row of the headings. */
  headerRow: number;
  /** The day the workbook was last kept: rows without a finish date are dated this. */
  asOf: string;
  /** Headings that differ from the live workbook's, as "theirs → ours". */
  rename: Record<string, string>;
  /** Every row of this workbook is After Delivery (it has no EW column). */
  allAfterDelivery: boolean;
};

export const OLD_BOOKS: Record<OldBookKind, OldBook> = {
  "2025": {
    label: "After Delivery 2025",
    tab: "Main",
    headerRow: 0,
    asOf: "2025-12-31",
    rename: {},
    allAfterDelivery: false,
  },
  "2024": {
    label: "After Delivery 2024",
    tab: "Main",
    headerRow: 1,
    asOf: "2024-12-31",
    rename: {},
    allAfterDelivery: false,
  },
  "2024-03": {
    label: "Follow-up as of 24 March 2024",
    tab: "Progress Sheet For All (Post)",
    headerRow: 0,
    asOf: "2024-03-24",
    rename: {
      "Paid on": "Invoice Paid on",
      "Assigned Project Manager": "Assigned PM",
      "Scope Of Works": "Scope of work",
      "Actual Finish": "Actual Finish Date",
    },
    allAfterDelivery: true,
  },
};

/** Headings with line breaks and stray spaces, as one clean line. */
export const cleanHeading = (heading: string) => heading.replace(/\s+/g, " ").trim();

/**
 * An old sheet only closes cases: "completed" and the older words for it,
 * cancelled and void. A running status from years ago says nothing about now.
 */
export function oldSheetStatus(status: unknown): string {
  const s = String(status ?? "")
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (["completed", "deemed to handed over", "delivered", "no need to deliver"].includes(s)) {
    return "completed";
  }
  if (s === "cancelled") return "cancelled";
  if (s === "void") return "void";
  return "";
}

/** Older spellings of people still in the PM list, as "theirs (lower case) → ours". */
export const PM_ALIASES: Record<string, string> = {
  "omar abdelhai": "Omar Abd El Hai",
  "mohamed emera": "Mohamed Emeira",
};

/** Older names of zones, as "theirs (lower case) → the register's". */
export const ZONE_ALIASES: Record<string, string> = {
  "ancient sand": "Ancient Sands",
  "phase 1": "Phases",
  "phase 2": "Phases",
  "phase 3": "Phases",
  "phase 4": "Phases",
  "phase 5": "Phases",
  "joubal lagoon": "Joubal",
  "joubal view": "Joubal",
  joubal1: "Joubal",
  "water side": "Waterside",
  tawilla: "Tawila",
  "west golf 2": "West Golf",
  "west golf 3": "West Golf",
};

export type OldSheetRow = SheetRow & { as_of: string };

/**
 * One row of an old workbook. `knownZones` (lower case → the register's own
 * spelling) keeps the old sheets' spellings of zones out of the register: a
 * zone is taken only when the register already uses that name, and written
 * the way the register writes it.
 */
export function toOldRow(
  raw: Record<string, unknown>,
  book: OldBook,
  knownZones?: ReadonlyMap<string, string>,
): OldSheetRow | null {
  const r: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const heading = cleanHeading(key);
    r[book.rename[heading] ?? heading] = value;
  }
  if (book.allAfterDelivery) r["EW"] = "After Delivery";
  const row = toRow(r);
  if (!row) return null;
  row.fields.status = oldSheetStatus(r["Project Status"]);
  row.pm_name = PM_ALIASES[row.pm_name.toLowerCase()] ?? row.pm_name;
  const zone = (row.fields.zone ?? "").replace(/\s+/g, " ").trim();
  const zoneName = ZONE_ALIASES[zone.toLowerCase()] ?? zone;
  row.fields.zone = knownZones ? (knownZones.get(zoneName.toLowerCase()) ?? "") : zoneName;
  // a finish date after the workbook's own date is a plan, not a fact
  const finish = isoDate(r["Actual Finish Date"]);
  if (finish > book.asOf) row.fields.actual_finish = "";
  const start = row.fields.actual_start ?? "";
  if (start > book.asOf) row.fields.actual_start = "";
  const asOf = finish && finish <= book.asOf ? finish : book.asOf;
  return { ...row, as_of: asOf };
}

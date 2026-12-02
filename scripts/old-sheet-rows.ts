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
      "E-mails": "Client E-Mail",
      "Serial (Agreement)": "Contractor Serial (Agreement)",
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

export type OldSheetRow = SheetRow & {
  as_of: string;
  /** The contractor the sheet names (with its agreement serial), for cases the register has no agreement for. */
  contractor: string;
};

const words = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

/** The sheet's free-text columns as one note: what was written, labelled where it helps. */
export function oldNotes(r: Record<string, unknown>): string {
  const parts = [
    words(r["Notes"]),
    words(r["Contractor's Note"]) && `Contractor's note: ${words(r["Contractor's Note"])}`,
    words(r["Hold Reason"]) && `Hold reason: ${words(r["Hold Reason"])}`,
    words(r["Action required"]) && `Action required: ${words(r["Action required"])}`,
  ].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join("\n").slice(0, 4000);
}

/** "a@x.com; b@y.com" from a cell of addresses split by commas, semicolons or spaces. */
export function tidyEmails(value: unknown): string {
  const found = words(value)
    .split(/[;,\s]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(part));
  return [...new Set(found)].join("; ");
}

/** The contractor a row names, with its agreement serial; "Pending Agreement" is not one. */
export function oldContractor(r: Record<string, unknown>): string {
  const name = words(r["Contractor"]);
  if (!name || /^pending agreement$/i.test(name) || name === "0") return "";
  const serialRaw = r["Contractor Serial (Agreement)"];
  const serial =
    typeof serialRaw === "number" ? String(serialRaw) : words(serialRaw).replace(/^0$/, "");
  return serial ? `${name} (agreement ${serial})` : name;
}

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
  row.fields.client_email = tidyEmails(r["Client E-Mail"]);
  return { ...row, as_of: asOf, contractor: oldContractor(r) };
}

/** Every planning workbook whose notes are kept, old or current. */
export type NotesBookKind = OldBookKind | "ad" | "bd";

export const NOTES_BOOKS: Record<
  NotesBookKind,
  { label: string; tab: string; headerRow: number; system: "GS" | "RE" }
> = {
  "2024-03": {
    label: "Follow-up Mar 2024",
    tab: OLD_BOOKS["2024-03"].tab,
    headerRow: 0,
    system: "GS",
  },
  "2024": { label: "AD 2024", tab: "Main", headerRow: 1, system: "GS" },
  "2025": { label: "AD 2025", tab: "Main", headerRow: 0, system: "GS" },
  ad: { label: "AD sheet", tab: "Main", headerRow: 0, system: "GS" },
  bd: { label: "BD sheet", tab: "Planning", headerRow: 2, system: "RE" },
};

/** Oldest first: the order notes are added in, so a case's notes read as they were written. */
export const NOTES_ORDER: NotesBookKind[] = ["2024-03", "2024", "2025", "ad", "bd"];

/** The invoice and the note of one row of any planning workbook; null when it has neither. */
export function toNoteRow(
  raw: Record<string, unknown>,
): { invoice_id: string; note: string } | null {
  const r: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) r[cleanHeading(key)] = value;
  const invoice = String(r["Invoice #"] ?? "").replace(/[^0-9]/g, "");
  const note = oldNotes(r);
  return invoice && note ? { invoice_id: invoice, note } : null;
}

/**
 * The unit dates sheet of the Units page: one row per unit, with its
 * contractual delivery, readiness and handover dates. Downloaded filled with
 * what the tool has, changed in Excel, uploaded back. A unit that has cases
 * and is not in the uploaded sheet becomes a legacy unit (already delivered).
 * Pure helpers, so the comparison is unit-tested.
 */
import { excelDate } from "./parse";

export type UnitDatesRow = {
  unitCode: string;
  project?: string;
  deliveryDate: string;
  readinessDate: string;
  handoverDate: string;
  legacy: boolean;
  /** How many cases the unit has (shown, never read back). */
  cases?: number;
};

export const DATES_HEADINGS = [
  "Unit",
  "Project",
  "Contractual delivery date",
  "Readiness date",
  "Handover date",
  "Legacy unit",
  "Cases",
] as const;

const DATE_FIELDS = ["deliveryDate", "readinessDate", "handoverDate"] as const;
type DateField = (typeof DATE_FIELDS)[number];
export const DATE_LABELS: Record<DateField, string> = {
  deliveryDate: "Contractual delivery date",
  readinessDate: "Readiness date",
  handoverDate: "Handover date",
};

const key = (value: string) => value.trim().toLocaleLowerCase();
const YES = /^(yes|y|true|1|legacy)$/i;

/** Rows of an uploaded sheet (first row = headings), by heading name. */
export function readDatesSheet(sheet: unknown[][]): {
  rows: UnitDatesRow[];
  bad: { unitCode: string; field: string; value: string }[];
  problem: string | null;
} {
  const head = (sheet[0] ?? []).map((cell) => key(String(cell ?? "")));
  const at = (name: string) => head.indexOf(key(name));
  const u = at("Unit");
  const cols: Record<DateField, number> = {
    deliveryDate: at(DATE_LABELS.deliveryDate),
    readinessDate: at(DATE_LABELS.readinessDate),
    handoverDate: at(DATE_LABELS.handoverDate),
  };
  const legacyAt = at("Legacy unit");
  if (u < 0 || DATE_FIELDS.some((field) => cols[field] < 0)) {
    return {
      rows: [],
      bad: [],
      problem: `The file needs the headings Unit, ${DATE_FIELDS.map((f) => DATE_LABELS[f]).join(", ")} in its first row.`,
    };
  }
  const rows: UnitDatesRow[] = [];
  const bad: { unitCode: string; field: string; value: string }[] = [];
  const seen = new Set<string>();
  for (const line of sheet.slice(1)) {
    const unitCode = String(line[u] ?? "").trim();
    if (!unitCode || seen.has(key(unitCode))) continue;
    seen.add(key(unitCode));
    const row: UnitDatesRow = {
      unitCode,
      deliveryDate: "",
      readinessDate: "",
      handoverDate: "",
      legacy: legacyAt >= 0 && YES.test(String(line[legacyAt] ?? "").trim()),
    };
    let ok = true;
    for (const field of DATE_FIELDS) {
      const cell = line[cols[field]];
      if (cell === null || cell === undefined || String(cell).trim() === "") continue;
      const date = excelDate(cell as Parameters<typeof excelDate>[0]);
      if (!date || Number.isNaN(Date.parse(date))) {
        bad.push({ unitCode, field: DATE_LABELS[field], value: String(cell) });
        ok = false;
        continue;
      }
      row[field] = date;
    }
    if (ok) rows.push(row);
  }
  return { rows, bad, problem: null };
}

/** One unit an upload would change, as sent to the tool. */
export type UnitDatesChange = {
  unitCode: string;
  deliveryDate?: string;
  readinessDate?: string;
  handoverDate?: string;
  legacy: boolean;
  /** What the tool has now; absent for a unit the list does not have. */
  was?: UnitDatesRow;
};

/**
 * What an upload would do: `changes` are units in the sheet that differ,
 * `added` are units the list does not have yet, `toLegacy` are units that
 * have cases and are not in the sheet.
 */
export function compareDatesSheet(
  current: UnitDatesRow[],
  missing: { unitCode: string; cases: number }[],
  uploaded: UnitDatesRow[],
): { changes: UnitDatesChange[]; added: UnitDatesChange[]; toLegacy: UnitDatesChange[] } {
  const byUnit = new Map(current.map((row) => [key(row.unitCode), row]));
  const inSheet = new Set(uploaded.map((row) => key(row.unitCode)));
  const changes: UnitDatesChange[] = [];
  const added: UnitDatesChange[] = [];
  for (const row of uploaded) {
    const now = byUnit.get(key(row.unitCode));
    if (!now) {
      const fresh: UnitDatesChange = { unitCode: row.unitCode, legacy: row.legacy };
      for (const field of DATE_FIELDS) if (row[field]) fresh[field] = row[field];
      added.push(fresh);
      continue;
    }
    const change: UnitDatesChange = { unitCode: now.unitCode, legacy: row.legacy, was: now };
    let differs = row.legacy !== now.legacy;
    for (const field of DATE_FIELDS) {
      if (row[field] !== (now[field] ?? "")) {
        change[field] = row[field];
        differs = true;
      }
    }
    if (differs) changes.push(change);
  }
  const toLegacy: UnitDatesChange[] = [
    ...current
      .filter((row) => (row.cases ?? 0) > 0 && !row.legacy && !inSheet.has(key(row.unitCode)))
      .map((row) => ({ unitCode: row.unitCode, legacy: true, was: row })),
    ...missing
      .filter((row) => !inSheet.has(key(row.unitCode)))
      .map((row) => ({ unitCode: row.unitCode, legacy: true })),
  ];
  return { changes, added, toLegacy };
}

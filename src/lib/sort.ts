/**
 * Sorting, shared by every list in the tool.
 *
 * Two rules that hold everywhere, so a column behaves the same on every screen:
 *
 * 1. **Blanks sink.** A unit with no project manager, no finish date or no
 *    verdict goes to the bottom whichever way the arrow points. Sorting is for
 *    finding the extremes among real values; a wall of blanks at the top is
 *    never what was wanted.
 * 2. **Numbers inside names count as numbers.** "Ancient Hill 5" comes before
 *    "Ancient Hill 56", not after it as plain text ordering would have it.
 */

export type SortDirection = "asc" | "desc";

export interface SortState<Field extends string = string> {
  field: Field;
  direction: SortDirection;
}

/** A field the owner can sort a list by, named as it appears on screen. */
export interface SortOption<Field extends string = string> {
  field: Field;
  label: string;
  /**
   * True when "biggest first" is the useful default for this field — progress,
   * photo counts, anything where the interesting end is the top.
   */
  descendingFirst?: boolean;
}

// Made once: `localeCompare` with options builds a comparer on every call,
// which was the largest single cost of opening a long sorted list (plan 055).
const TEXT = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const NATURAL = new Intl.Collator(undefined, { numeric: true });

/** Text in reading order with numbers by value ("U-2" before "U-10"); for `Array.sort`. */
export function naturalCompare(a: string, b: string): number {
  return NATURAL.compare(a, b);
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/** Compare two sortable values, ignoring direction. Blanks are handled by the caller. */
function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return TEXT.compare(String(a), String(b));
}

/**
 * Sort a copy of `rows` by whatever `value` reads off each one.
 *
 * `tieBreak` keeps the order stable and predictable when the sorted field is
 * equal — without it, sorting 152 units by "status" would shuffle them within
 * each status on every reload.
 */
export function sortRows<T>(
  rows: readonly T[],
  value: (row: T) => unknown,
  direction: SortDirection,
  tieBreak?: (row: T) => unknown,
): T[] {
  const sign = direction === "asc" ? 1 : -1;

  return [...rows].sort((left, right) => {
    const a = value(left);
    const b = value(right);

    // Blanks last, both ways round.
    const aBlank = isBlank(a);
    const bBlank = isBlank(b);
    if (aBlank && bBlank) return tieBreak ? compare(tieBreak(left), tieBreak(right)) : 0;
    if (aBlank) return 1;
    if (bBlank) return -1;

    const result = compare(a, b);
    if (result !== 0) return result * sign;
    return tieBreak ? compare(tieBreak(left), tieBreak(right)) : 0;
  });
}

/**
 * What clicking a column header should do.
 *
 * Clicking the column already being sorted flips it; clicking a different one
 * starts on that column's own natural direction.
 */
export function nextSort<Field extends string>(
  current: SortState<Field>,
  field: Field,
  options: readonly SortOption<Field>[],
): SortState<Field> {
  if (current.field === field) {
    return { field, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  const option = options.find((candidate) => candidate.field === field);
  return { field, direction: option?.descendingFirst ? "desc" : "asc" };
}

/**
 * Read a sort out of the address bar, falling back to the screen's default.
 *
 * An unknown field name is ignored rather than trusted — the value comes from a
 * URL anyone can type.
 */
export function sortFromParams<Field extends string>(
  params: { sort?: string; dir?: string },
  options: readonly SortOption<Field>[],
  fallback: SortState<Field>,
): SortState<Field> {
  const field = options.find((option) => option.field === params.sort)?.field;
  if (!field) return fallback;
  return { field, direction: params.dir === "desc" ? "desc" : "asc" };
}

/**
 * Rank a set of known labels so a status column sorts by severity rather than
 * by spelling — BEHIND before ON TRACK before AHEAD is what a person means by
 * "sort by status".
 */
export function rankBy<T extends string>(order: readonly T[]): (value: T | null) => number {
  const positions = new Map(order.map((value, index) => [value, index]));
  return (value) => (value === null ? order.length : (positions.get(value) ?? order.length));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * What a cell's text is worth when a list is sorted by its column: a number
 * for amounts and percentages ("EGP 1,250,000", "+3.5%", "12 days"), a day
 * count for dates as the tool writes them ("09 Dec 2026", "Dec 2026",
 * "2026-12-09"), null for a blank or a dash, and the text otherwise.
 */
export function cellSortValue(text: string | null | undefined): string | number | null {
  const tidy = (text ?? "").replace(/\s+/g, " ").trim();
  if (!tidy || /^[—–-]+$/.test(tidy)) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(tidy);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) / 86400000;
  const written = /^(?:(\d{1,2}) )?([A-Za-z]{3})[a-z]* (\d{4})\b/.exec(tidy);
  if (written) {
    const month = MONTHS.indexOf(written[2]!.toLowerCase());
    if (month >= 0) {
      return Date.UTC(Number(written[3]), month, Number(written[1] ?? 1)) / 86400000;
    }
  }

  // an amount, a percentage or a count, with what the tool writes around it
  const figure = /^(?:EGP\s*)?([+-]?\d[\d,]*(?:\.\d+)?)\s*(?:%|days?|d|EGP|cases?|units?)?$/i.exec(
    tidy,
  );
  if (figure) return Number(figure[1]!.replace(/,/g, ""));
  return tidy;
}

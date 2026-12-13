/**
 * The weekly full copy (plan 061): the tool's only backup is the workbook the
 * admin downloads. These rules say how old the last one is and when to remind.
 */

/** A full copy older than this many days is due again. */
export const FULL_COPY_EVERY_DAYS = 7;

/** What the setting `full_copy_last` holds once a copy was noted. */
export type FullCopyNote = { at: string; by: string | null };

/** The setting's value as a note, or null (never noted, or not readable). */
export function readFullCopyNote(value: unknown): FullCopyNote | null {
  if (!value || typeof value !== "object") return null;
  const { at, by } = value as { at?: unknown; by?: unknown };
  if (typeof at !== "string" || Number.isNaN(Date.parse(at))) return null;
  return { at, by: typeof by === "string" && by.trim() ? by : null };
}

/** Whole days since the last full copy (null: never), and whether one is due. */
export function fullCopyAge(
  note: FullCopyNote | null,
  now: Date,
): { days: number | null; due: boolean } {
  if (!note) return { days: null, due: true };
  const days = Math.max(0, Math.floor((now.getTime() - Date.parse(note.at)) / 86_400_000));
  return { days, due: days >= FULL_COPY_EVERY_DAYS };
}

/** "today", "yesterday", "9 days ago": how long ago the last copy was made. */
export function fullCopyAgeText(days: number): string {
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

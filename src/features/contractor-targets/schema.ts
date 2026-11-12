import { z } from "zod";
import { monthSchema } from "@/features/targets/schema";

/** Contractor targets (docs/SPEC.md thing 18). Percentages are cumulative. */

export const contractorMonthSchema = z.object({ month: monthSchema });

export const overrideContractorSchema = z.object({
  month: monthSchema,
  agreementId: z.guid(),
  // month-end progress typed in percent (0–100); empty goes back to the proposal
  percent: z.union([
    z.literal(""),
    z.coerce.number().min(0, "0 or more.").max(100, "100 at most."),
  ]),
  note: z.string().trim().max(500),
});

/** One row of the filled-in progress template, as the browser read it. */
export const progressRowSchema = z.object({
  agreement_id: z.guid(),
  poc: z
    .number()
    .min(0, "Progress cannot be below 0%.")
    .max(1, "Progress cannot pass 100%.")
    .nullable(),
  invoice_no: z.string().trim().max(60).nullable(),
  invoice_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  site_engineer: z.string().trim().max(120).nullable(),
});
export type ProgressRow = z.infer<typeof progressRowSchema>;

export const progressUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(300),
  rows: z.array(progressRowSchema).min(1, "The file has no agreements.").max(5000),
});

export type ProgressPreview = {
  rows: number;
  unknown: number;
  progress_changed: number;
  engineers_changed: number;
  invalid: number;
  lower: { ref: string; unit: string | null; before: number; after: number }[];
};

/** The columns of the progress template, in order. The first ties a row to its agreement. */
export const TEMPLATE_COLUMNS = [
  "Agreement ID (do not edit)",
  "Contractor",
  "Site engineer",
  "Unit",
  "Case",
  "Scope",
  "Agreement",
  "Agreement value (EGP)",
  "Progress now %",
  "Invoiced % to date",
  "Invoice no.",
  "Invoice date",
] as const;

/**
 * The template's columns are in percent: 60 → 0.6, and 1 → 0.01 (one percent,
 * never "all of it"). A cell Excel formats as a percentage arrives as a
 * fraction; the reader passes `formatted` = true for those. Blank → null.
 */
export function readPercent(cell: unknown, formatted = false): number | null {
  if (cell === null || cell === undefined) return null;
  if (typeof cell === "number" && Number.isFinite(cell)) return formatted ? cell : cell / 100;
  const s = String(cell).trim();
  if (!s) return null;
  const n = Number.parseFloat(s.replace(/[%,]/g, ""));
  if (!Number.isFinite(n)) return null;
  return n / 100;
}

/** "eng. hany  anwar" → "Hany Anwar": one person, one spelling. */
export function tidyName(value: unknown): string | null {
  const s = String(value ?? "")
    .replace(/^\s*eng\.?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return s ? s.replace(/(^|\s)(\S)/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase()) : null;
}

/** An Excel date (serial or text) as YYYY-MM-DD, or null. */
export function readDate(cell: unknown): string | null {
  if (typeof cell === "number" && Number.isFinite(cell) && cell > 1) {
    const ms = Date.UTC(1899, 11, 30) + Math.floor(cell + 1e-6) * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(cell ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return null;
}

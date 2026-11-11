import { z } from "zod";

/** A month as the first day, e.g. "2026-12-01". The URL carries "2026-12". */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Choose a month.");

export function monthFromParam(value: string | undefined, fallback: string): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : fallback;
}

/** The current month in Cairo, as its first day ("2026-11-01"). */
export function currentMonthInCairo(now: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return `${ymd.slice(0, 7)}-01`;
}

export const setRequirementSchema = z.object({
  month: monthSchema,
  stream: z.enum(["after_delivery", "before_delivery"]),
  amount: z.coerce.number({ message: "Enter an amount." }).min(0, "Enter 0 or more.").max(1e12),
});

export const monthActionSchema = z.object({ month: monthSchema });

export const overrideTargetSchema = z.object({
  month: monthSchema,
  caseId: z.guid(),
  // typed in points (0–100); empty clears the override
  points: z.union([z.literal(""), z.coerce.number().min(0, "0 or more.").max(100, "100 at most.")]),
  note: z.string().trim().min(3, "A note is required.").max(500),
});

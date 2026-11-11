import { z } from "zod";

const line = z.object({
  key: z.number().int().positive(),
  amount: z.number().finite(),
  remaining: z.number().finite(),
  poc: z.number().finite().optional(),
  unit: z.string().max(100).optional(),
  client: z.string().max(300).optional(),
  date: z.iso.date().optional(),
});

/** One parsed finance file, as the browser sends it. */
export const importFinanceSchema = z.object({
  system: z.enum(["GS", "RE"]),
  fileName: z.string().trim().min(1).max(300),
  asOf: z.iso.date({ message: "Give the date the file is as of." }),
  lines: z.array(line).min(1, "The file has no rows.").max(10000),
});

export const financeSwitchSchema = z.object({ on: z.boolean() });

export const FINANCE_LISTS = {
  completed_but_deferred: "Completed by the PM, still deferred at finance",
  finance_ahead: "Finance ahead of the PM (more than 5 points)",
  not_in_register: "In the finance file, not in the register",
  void_but_deferred: "VOID or Cancelled, still deferred at finance",
} as const;
export type FinanceList = keyof typeof FINANCE_LISTS;

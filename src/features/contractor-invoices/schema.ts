import { z } from "zod";
import { monthSchema } from "@/features/targets/schema";

/** What the review asks the database: the month, and the serials read from the files. */
export const invoiceLinesSchema = z.object({
  month: monthSchema,
  keys: z
    .array(z.tuple([z.enum(["GS", "OD"]), z.string().trim().min(1).max(40)]))
    .min(1, "The files hold no line to review.")
    .max(8000, "Too many lines in one review: upload fewer files at a time."),
});

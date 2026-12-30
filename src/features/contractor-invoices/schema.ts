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

const fraction = z.number().min(-1).max(2);
const money = z.number().min(-1e13).max(1e13).nullable();

/** A line of a contractor's file as it is kept, with the total the admin approved (null: the contractor's own). */
export const savedLineSchema = z.object({
  tab: z.string().max(200),
  serial: z.string().trim().min(1).max(40),
  unit: z.string().max(200),
  works: z.string().max(400),
  value: money,
  before: fraction,
  month: fraction,
  total: fraction,
  claim: money,
  approved: z.number().min(0).max(1).nullable(),
});
export type SavedLine = z.infer<typeof savedLineSchema>;

const savedFileSchema = z.object({
  name: z.string().trim().min(1).max(300),
  system: z.enum(["GS", "OD"]),
  contractor: z.enum(["golf", "marina"]),
  linesRead: z.number().int().min(0).max(100000),
  lines: z.array(savedLineSchema).max(6000, "Too many lines in one file to save."),
  invoiceClaimed: money,
  invoiceApproved: money,
  revenueApproved: money,
  revenuePm: money,
});
export type SavedFileInput = z.infer<typeof savedFileSchema>;

/**
 * A month's review to keep: one invoice per system and contractor (two files
 * of one contractor arrive already joined, `filesToKeep`).
 */
export const saveReviewSchema = z.object({
  month: monthSchema,
  files: z
    .array(savedFileSchema)
    .min(1, "There is no invoice to save.")
    .max(8)
    .refine(
      (files) => new Set(files.map((f) => `${f.system}|${f.contractor}`)).size === files.length,
      "Two invoices are for the same contractor and system. Review the files again and save.",
    ),
});

export const reviewMonthSchema = z.object({ month: monthSchema });

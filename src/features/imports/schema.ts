import { z } from "zod";

export const reportTypeSchema = z.enum(["invoice_detail", "invoice_summary", "agreement"]);
export const financeSystemSchema = z.enum(["GS", "RE"]);

/** Rows sent per request. Small enough to stay well inside the 1 MB action limit. */
export const IMPORT_CHUNK_ROWS = 250;

const key = z.object({
  id: z.string().regex(/^\d{1,15}$/),
  ref: z.string().regex(/^\d{1,15}$/),
});

export const previewImportSchema = z.object({
  reportType: reportTypeSchema,
  financeSystem: financeSystemSchema,
  keys: z.array(key).min(1).max(60000),
});

export const beginImportSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  reportType: reportTypeSchema,
  financeSystem: financeSystemSchema,
});

// A row is a flat object of column name -> text, exactly as parse.ts builds it.
const row = z.record(z.string().regex(/^[a-z_]{2,40}$/), z.string().max(4000));

export const importChunkSchema = z.object({
  batchId: z.guid(),
  reportType: reportTypeSchema,
  rows: z.array(row).min(1).max(IMPORT_CHUNK_ROWS),
});

export const finishImportSchema = z.object({ batchId: z.guid() });

export type ImportCounts = {
  added: number;
  changed: number;
  unchanged: number;
  rejected: number;
  /** Values the file would change but an admin had changed by hand (kept, reported). */
  kept?: number;
  /** New cases given to the PMs already on the unit's running case (plan 049). */
  autoAssigned?: number;
};
export type ImportPreview = {
  total: number;
  existing: number;
  new: number;
  fit: number;
  fitOther: number;
};

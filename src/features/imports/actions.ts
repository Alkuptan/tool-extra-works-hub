"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import {
  beginImportSchema,
  finishImportSchema,
  importChunkSchema,
  previewImportSchema,
  type ImportCounts,
  type ImportPreview,
} from "./schema";

// An import is: preview -> begin -> one request per chunk of rows -> finish.
// The matching rules live in the database (import_cases_chunk and
// import_agreements_chunk in 0007_register_rules.sql); these actions only
// validate the shape and pass the rows on.

const OTHER = { GS: "OD Real Estate", RE: "Gouna Services" } as const;

export async function previewImport(input: unknown): Promise<Result<ImportPreview>> {
  try {
    await requireRole("admin");
    const parsed = previewImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues,
        "The file could not be read as an iGouna report.",
      );
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("import_preview", {
      p_finance_system: parsed.data.financeSystem,
      p_report_type: parsed.data.reportType,
      p_keys: parsed.data.keys,
    });
    if (error) throw toRuleError(error);
    const result = data as {
      total: number;
      existing: number;
      new: number;
      fit: number;
      fit_other: number;
    };
    // Invoice numbers overlap between the two finance systems. If the file's
    // invoice + quotation pairs match the OTHER system, it was filed under the
    // wrong one — refuse rather than create thousands of wrong cases.
    if (result.fit_other > result.fit) {
      throw new ValidationError(
        null,
        `This file looks like ${OTHER[parsed.data.financeSystem]}: ${result.fit_other} of its rows match that system and ${result.fit} match the one you chose.`,
      );
    }
    return toResult({
      total: result.total,
      existing: result.existing,
      new: result.new,
      fit: result.fit,
      fitOther: result.fit_other,
    });
  } catch (err) {
    return fromError(err);
  }
}

export async function beginImport(input: unknown): Promise<Result<{ batchId: string }>> {
  try {
    await requireRole("admin");
    const parsed = beginImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("import_begin", {
      p_file_name: parsed.data.fileName,
      p_report_type: parsed.data.reportType,
      p_finance_system: parsed.data.financeSystem,
    });
    if (error) throw toRuleError(error);
    return toResult({ batchId: data as string });
  } catch (err) {
    return fromError(err);
  }
}

export async function importChunk(input: unknown): Promise<Result<ImportCounts>> {
  try {
    await requireRole("admin");
    const parsed = importChunkSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, "Some rows in the file could not be read.");
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(
      parsed.data.reportType === "agreement" ? "import_agreements_chunk" : "import_cases_chunk",
      { p_batch_id: parsed.data.batchId, p_rows: parsed.data.rows },
    );
    if (error) throw toRuleError(error);
    return toResult(data as ImportCounts);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Closes the import. New works cases on a unit that already has a running
 * case go to that case's PMs here (0054): the count comes back.
 */
export async function finishImport(input: unknown): Promise<Result<{ autoAssigned: number }>> {
  try {
    await requireRole("admin");
    const parsed = finishImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("import_finish", { p_batch_id: parsed.data.batchId });
    if (error) throw toRuleError(error);
    const { data: batch } = await supabase
      .from("import_batches")
      .select("auto_assigned")
      .eq("id", parsed.data.batchId)
      .maybeSingle();
    revalidatePath("/import");
    revalidatePath("/import/history");
    revalidatePath("/cases");
    return toResult({ autoAssigned: batch?.auto_assigned ?? 0 });
  } catch (err) {
    return fromError(err);
  }
}

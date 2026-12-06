"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { log } from "@/lib/log";
import {
  beginUnitImportSchema,
  setUnitClientSchema,
  setUnitClientsSchema,
  setUnitDatesSchema,
  stageUnitImportSchema,
  unitImportIdSchema,
  updateUnitFieldSchema,
  type UnitImportPreview,
} from "./schema";

/** Admin only, always with a note — legacy units with no dates are filled in this way. */
export async function updateUnitField(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = updateUnitFieldSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_update_unit_field", {
      p_unit_id: parsed.data.unitId,
      p_field: parsed.data.field,
      p_value: parsed.data.value,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidatePath("/units");
    revalidatePath(`/units/${parsed.data.unitId}`);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

// ---------------------------------------------------------------- unit source imports
// The workbook is read in the admin's browser (./parse.ts). An import is:
// begin -> stage the rows in chunks -> preview -> apply. The rules live in
// 0016_unit_imports.sql, which re-checks the admin at every step.

export async function beginUnitImport(input: unknown): Promise<Result<{ importId: string }>> {
  try {
    await requireRole("admin");
    const parsed = beginUnitImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("unit_import_begin", {
      p_source: parsed.data.source,
      p_file_name: parsed.data.fileName,
    });
    if (error) throw toRuleError(error);
    return toResult({ importId: String(data) });
  } catch (err) {
    return fromError(err);
  }
}

export async function stageUnitImport(input: unknown): Promise<Result<{ staged: number }>> {
  try {
    await requireRole("admin");
    const parsed = stageUnitImportSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, "Some rows in the file could not be read.");
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("unit_import_stage", {
      p_import_id: parsed.data.importId,
      p_rows: parsed.data.rows,
    });
    if (error) throw toRuleError(error);
    return toResult({ staged: Number(data) });
  } catch (err) {
    return fromError(err);
  }
}

export async function previewUnitImport(input: unknown): Promise<Result<UnitImportPreview>> {
  try {
    await requireRole("admin");
    const parsed = unitImportIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("unit_import_preview", {
      p_import_id: parsed.data.importId,
    });
    if (error) throw toRuleError(error);
    return toResult(data as unknown as UnitImportPreview);
  } catch (err) {
    return fromError(err);
  }
}

export async function applyUnitImport(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = unitImportIdSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("unit_import_apply", {
      p_import_id: parsed.data.importId,
    });
    if (error) throw toRuleError(error);
    log.info("Unit file imported", {
      userId: user.id,
      importId: parsed.data.importId,
      result: data,
    });
    revalidatePath("/units", "layout");
    revalidatePath("/cases", "layout");
    revalidatePath("/my-cases");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

function revalidateClients() {
  revalidatePath("/units", "layout");
  revalidatePath("/cases", "layout");
  revalidatePath("/my-cases");
  revalidatePath("/newsletters", "layout");
}

/** A unit's client name and emails; every case of the unit takes them (0028). */
export async function setUnitClient(input: unknown): Promise<Result<{ cases: number }>> {
  try {
    await requireRole("admin");
    const parsed = setUnitClientSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_unit_client", {
      p_unit_id: parsed.data.unitId,
      p_name: parsed.data.clientName,
      p_emails: parsed.data.clientEmails,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateClients();
    return toResult({ cases: Number(data ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

/** The filled client template: all of its changed rows, or none. */
export async function setUnitClients(
  input: unknown,
): Promise<Result<{ units: number; cases: number }>> {
  try {
    await requireRole("admin");
    const parsed = setUnitClientsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_unit_clients", {
      p_rows: parsed.data.rows.map((r) => ({
        unit_code: r.unitCode,
        client_name: r.clientName,
        client_emails: r.clientEmails,
      })),
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateClients();
    return toResult(data as { units: number; cases: number });
  } catch (err) {
    return fromError(err);
  }
}

/** The uploaded unit dates sheet: all of its changed units, or none (0039). */
export async function setUnitDates(
  input: unknown,
): Promise<Result<{ units: number; added: number; legacy: number; casesSet: number }>> {
  try {
    const user = await requireRole("admin");
    const parsed = setUnitDatesSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_unit_dates", {
      p_rows: parsed.data.rows.map((r) => ({
        unit_code: r.unitCode,
        ...(r.deliveryDate === undefined ? {} : { delivery_date: r.deliveryDate }),
        ...(r.readinessDate === undefined ? {} : { readiness_date: r.readinessDate }),
        ...(r.handoverDate === undefined ? {} : { handover_date: r.handoverDate }),
        legacy: r.legacy,
      })),
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    const result = data as { units: number; added: number; legacy: number; cases_set: number };
    log.info("Unit dates sheet applied", { userId: user.id, result });
    revalidatePath("/units", "layout");
    revalidatePath("/cases", "layout");
    revalidatePath("/my-cases");
    return toResult({
      units: result.units,
      added: result.added,
      legacy: result.legacy,
      casesSet: result.cases_set,
    });
  } catch (err) {
    return fromError(err);
  }
}

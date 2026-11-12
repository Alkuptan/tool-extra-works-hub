"use server";

/**
 * Changes to a unit's newsletter: names, client line, folder link, stage,
 * Area of Concern, the progress override, and which cases count.
 *
 * Canonical envelope: signed in → allowed on this unit (can_write_nl_unit,
 * the RLS rule) → rate limit → Zod → write → revalidate → Result<T>.
 */

import { revalidatePath } from "next/cache";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { assertCanWriteCase, assertCanWriteUnit, checkEditRate, saveUnitSettings } from "./guard";
import {
  setConcernsSchema,
  setPocSchema,
  setQuotationIncludedSchema,
  setUnitClientsSchema,
  updateUnitSchema,
} from "./schema";

function refresh(unitId: string) {
  revalidatePath("/newsletters", "layout");
  revalidatePath(`/newsletters/units/${unitId}`);
}

export async function updateUnit(input: unknown): Promise<Result<null>> {
  try {
    const parsed = updateUnitSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, displayName, clientName, onedriveFolderUrl, stageOverride } = parsed.data;

    const { supabase } = await assertCanWriteUnit(id);
    await checkEditRate(supabase);

    const patch: Omit<TablesInsert<"newsletter_units">, "unit_id"> = {};
    if (displayName !== undefined)
      patch.display_name = displayName.trim() === "" ? null : displayName;
    if (clientName !== undefined) patch.client_name = clientName;
    if (onedriveFolderUrl !== undefined) patch.onedrive_folder_url = onedriveFolderUrl;
    if (stageOverride !== undefined) patch.stage_override = stageOverride;
    if (Object.keys(patch).length === 0) return toResult(null);

    await saveUnitSettings(supabase, id, patch);
    refresh(id);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function setUnitClients(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setUnitClientsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, titles, shown } = parsed.data;
    const { supabase } = await assertCanWriteUnit(id);
    await checkEditRate(supabase);
    await saveUnitSettings(supabase, id, { client_titles: titles, client_shown: shown });
    refresh(id);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function setUnitConcerns(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setConcernsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, concerns } = parsed.data;
    const { supabase } = await assertCanWriteUnit(id);
    await checkEditRate(supabase);
    await saveUnitSettings(supabase, id, { concerns_override: concerns });
    revalidatePath(`/newsletters/units/${id}`);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function setUnitPoc(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setPocSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, pocPercent } = parsed.data;
    const { supabase } = await assertCanWriteUnit(id);
    await checkEditRate(supabase);
    await saveUnitSettings(supabase, id, {
      poc_override: pocPercent === null ? null : Math.round(pocPercent * 100) / 100,
    });
    refresh(id);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Tick or untick a case for its unit's newsletter. */
export async function setQuotationIncluded(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setQuotationIncludedSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { quotationId, include } = parsed.data;
    const { supabase, unitId } = await assertCanWriteCase(quotationId);
    await checkEditRate(supabase);

    const { error } = await supabase
      .from("newsletter_case_ticks")
      .upsert({ case_id: quotationId, include }, { onConflict: "case_id" });
    if (error) throw error;

    refresh(unitId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

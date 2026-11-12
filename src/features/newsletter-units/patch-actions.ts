"use server";

/** The Quick screen's two quick writes: which patch a unit is in, and "sent" per cycle. */

import { revalidatePath } from "next/cache";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { assertCanWriteUnit, checkEditRate, saveUnitSettings } from "./guard";
import { setPatchSchema, setSentSchema } from "./schema";

export async function setUnitPatch(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setPatchSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, patch } = parsed.data;
    const { supabase } = await assertCanWriteUnit(unitId);
    await checkEditRate(supabase, "unit-patch", 240);
    await saveUnitSettings(supabase, unitId, { patch: patch === "" ? null : patch });
    revalidatePath("/newsletters", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function setUnitSent(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setSentSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { editionId, unitId, sent } = parsed.data;
    const { supabase, user } = await assertCanWriteUnit(unitId);
    await checkEditRate(supabase, "unit-sent", 240);

    const { error } = await supabase.from("edition_units").upsert(
      {
        edition_id: editionId,
        unit_id: unitId,
        sent_at: sent ? new Date().toISOString() : null,
        sent_by: sent ? user.id : null,
      },
      { onConflict: "edition_id,unit_id" },
    );
    if (error) throw error;

    revalidatePath("/newsletters", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

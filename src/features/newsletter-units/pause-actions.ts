"use server";

/** Pause a unit's newsletter until a date (it stops being chased until then). */

import { revalidatePath } from "next/cache";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { assertCanWriteUnit, checkEditRate, saveUnitSettings } from "./guard";
import { setPauseSchema } from "./schema";

export async function setUnitPause(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setPauseSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, pausedUntil } = parsed.data;
    const { supabase } = await assertCanWriteUnit(unitId);
    await checkEditRate(supabase, "unit-pause");
    await saveUnitSettings(supabase, unitId, { paused_until: pausedUntil });
    revalidatePath("/newsletters", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

"use server";

/**
 * Mark a unit's newsletter as on hold, or take the mark off, from the
 * newsletter page (0031, plan 022).
 *
 * It is a mark on the newsletter only: the unit is no longer chased for a
 * send and shows "On hold" with the reason. The cases keep their status,
 * dates and targets; a real hold is asked for on the case page (Requests).
 */

import { revalidatePath } from "next/cache";
import { ForbiddenError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { assertCanWriteUnit, checkEditRate, saveUnitSettings } from "./guard";
import { canHoldUnit } from "./permissions";
import { setUnitHoldSchema } from "./schema";

export async function setUnitHold(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setUnitHoldSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, hold, reason } = parsed.data;
    const { supabase, user } = await assertCanWriteUnit(unitId);
    if (!canHoldUnit(user)) throw new ForbiddenError("You cannot put newsletters on hold.");
    await checkEditRate(supabase);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
    await saveUnitSettings(
      supabase,
      unitId,
      hold
        ? { hold_reason: reason, hold_since: today, hold_by: user.id }
        : { hold_reason: null, hold_since: null, hold_by: null },
    );
    revalidatePath("/newsletters", "layout");
    revalidatePath(`/newsletters/units/${unitId}`);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

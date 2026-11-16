"use server";

/**
 * Put a unit's cases on hold, or resume them, from the newsletter page.
 *
 * The database decides which cases (0027 set_unit_hold): an admin acts on
 * every open works case of the unit, a PM on the ones they hold. Each case
 * gets a normal hold record, so the case page shows Hold with the reason and
 * the hold days move its finish dates when it is resumed.
 */

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { canHoldUnit } from "./permissions";
import { setUnitHoldSchema } from "./schema";

export async function setUnitHold(input: unknown): Promise<Result<{ cases: number }>> {
  try {
    const user = await requireUser();
    if (!canHoldUnit(user)) throw new ForbiddenError("You cannot put units on hold.");
    const parsed = setUnitHoldSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, hold, reason } = parsed.data;
    const supabase = await createClient();
    const { error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "unit-hold",
      p_max: 60,
      p_window_seconds: 3600,
    });
    if (rateError) throw toRuleError(rateError);
    const { data, error } = await supabase.rpc("set_unit_hold", {
      p_unit_id: unitId,
      p_on: hold,
      p_reason: reason,
    });
    if (error) throw toRuleError(error);
    revalidatePath("/newsletters", "layout");
    revalidatePath("/cases", "layout");
    revalidatePath("/my-cases");
    revalidatePath("/dashboard");
    return toResult({ cases: Number(data ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

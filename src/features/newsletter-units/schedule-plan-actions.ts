"use server";

/** Mark a unit "photos only" (never a timeline) or "should have a timeline". */

import { revalidatePath } from "next/cache";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { assertCanWriteUnit, checkEditRate, saveUnitSettings } from "./guard";
import { setPhotoSplitSchema, setSchedulePlanSchema } from "./schema";

export async function setSchedulePlan(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setSchedulePlanSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, plan } = parsed.data;
    const { supabase } = await assertCanWriteUnit(unitId);
    await checkEditRate(supabase, "schedule-plan", 240);
    await saveUnitSettings(supabase, unitId, { schedule_plan: plan });
    revalidatePath("/newsletters", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Two photos on the photo layout: one above the other, or side by side (plan 031). */
export async function setPhotoSplit(input: unknown): Promise<Result<null>> {
  try {
    const parsed = setPhotoSplitSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { unitId, split } = parsed.data;
    const { supabase } = await assertCanWriteUnit(unitId);
    await checkEditRate(supabase, "schedule-plan", 240);
    await saveUnitSettings(supabase, unitId, { photo_split: split });
    revalidatePath("/newsletters", "layout");
    revalidatePath(`/newsletters/units/${unitId}`);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

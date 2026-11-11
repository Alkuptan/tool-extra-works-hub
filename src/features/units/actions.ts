"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { updateUnitFieldSchema } from "./schema";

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

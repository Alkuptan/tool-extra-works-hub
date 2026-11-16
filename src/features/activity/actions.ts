"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { RateLimitedError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { revertChangeSchema } from "./schema";

/**
 * Put back the value one recorded change replaced. The database does it only
 * if the field still holds what that change gave it, and writes the revert as
 * a new entry with the note. Admin only (the function re-checks).
 */
export async function revertChange(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = revertChangeSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error: limitError, data: allowed } = await supabase.rpc("check_rate_limit", {
      p_scope: "revert_change",
      p_max: 60,
      p_window_seconds: 600,
    });
    if (limitError) throw limitError;
    if (!allowed) throw new RateLimitedError();
    const { error } = await supabase.rpc("revert_change", {
      p_change_id: parsed.data.changeId,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    // a reverted value can show anywhere the tool shows data
    revalidatePath("/", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

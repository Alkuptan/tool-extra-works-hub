"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, RateLimitedError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { canWorkOutFigures } from "./permissions";

/**
 * The admin asks for every case's saved figures to be worked out again. The
 * job does it on its next run (within 10 minutes); nothing is computed here.
 */
export async function workOutFiguresAgain(): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    if (!canWorkOutFigures(user)) throw new ForbiddenError();
    const supabase = await createClient();
    const { error: limitError, data: allowed } = await supabase.rpc("check_rate_limit", {
      p_scope: "figures_work_out_again",
      p_max: 6,
      p_window_seconds: 3600,
    });
    if (limitError) throw limitError;
    if (!allowed) throw new RateLimitedError();
    const { error } = await supabase.rpc("case_figures_work_out_again");
    if (error) throw toRuleError(error);
    revalidatePath("/activity");
    return toResult(null);
  } catch (error) {
    return fromError(error);
  }
}

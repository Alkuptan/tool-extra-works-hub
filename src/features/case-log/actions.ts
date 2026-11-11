"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { logEntrySchema, removeLogEntrySchema } from "./schema";

// 0014 functions: log_case_entry (admin, or the PM on their own case) and
// remove_case_log_entry (admin, with a note kept in the change history).

export async function logCaseEntry(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = logEntrySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("log_case_entry", {
      p_case_id: parsed.data.caseId,
      p_kind: parsed.data.kind,
      p_on: parsed.data.on,
      p_note: parsed.data.note ?? "",
    });
    if (error) throw toRuleError(error);
    revalidatePath(`/cases/${parsed.data.caseId}`);
    revalidatePath("/dashboard");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function removeLogEntry(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = removeLogEntrySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("remove_case_log_entry", {
      p_id: parsed.data.id,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidatePath("/cases", "layout");
    revalidatePath("/dashboard");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

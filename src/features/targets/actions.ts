"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import {
  monthActionSchema,
  overrideTargetSchema,
  recalculateSchema,
  setRequirementSchema,
  targetHoldSchema,
} from "./schema";

// Every write is a database function (0013, 0046) that re-checks the admin and
// that the month can still change: not issued, or issued and not ended yet.

function parse<T>(
  schema: {
    safeParse: (
      v: unknown,
    ) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
  },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
  }
  return parsed.data;
}

function refresh() {
  revalidatePath("/targets");
  revalidatePath("/cases");
}

export async function setRequirement(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(setRequirementSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_target_requirement", {
      p_month: data.month,
      p_stream: data.stream,
      p_amount: data.amount,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function generateTargets(input: unknown): Promise<Result<{ cases: number }>> {
  try {
    await requireRole("admin");
    const data = parse(monthActionSchema, input);
    const supabase = await createClient();
    const { data: count, error } = await supabase.rpc("generate_targets", { p_month: data.month });
    if (error) throw toRuleError(error);
    refresh();
    return toResult({ cases: Number(count ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

export async function overrideTarget(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(overrideTargetSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("override_target", {
      p_month: data.month,
      p_case_id: data.caseId,
      // empty clears the override; the generated types say number, NULL is meant
      p_pct: (data.points === "" ? null : data.points / 100) as unknown as number,
      p_note: data.note,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function issueTargets(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(monthActionSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("issue_targets", { p_month: data.month });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Reset and recalculate: a fresh set for the whole month, or only the cases of
 * the chosen PMs (the others keep their targets). Works on an issued month
 * until it ends; it stays issued.
 */
export async function recalculateTargets(input: unknown): Promise<Result<{ cases: number }>> {
  try {
    await requireRole("admin");
    const data = parse(recalculateSchema, input);
    const supabase = await createClient();
    const { data: count, error } = await supabase.rpc("recalculate_targets", {
      p_month: data.month,
      p_pm_ids: data.pmIds,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult({ cases: Number(count ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

/** Hold one case's target, or release it; the open months follow at once. */
export async function setTargetHold(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(targetHoldSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_target_hold", {
      p_case_id: data.caseId,
      p_on: data.on,
      p_note: data.note,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

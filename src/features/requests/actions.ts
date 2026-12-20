"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { RateLimitedError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import {
  adminChangeSchema,
  decideRequestSchema,
  lowerPocSchema,
  requestChangeSchema,
  setHoldSchema,
  withdrawRequestSchema,
} from "./schema";

// Every write goes through a 0010 database function, which re-checks who is
// calling and applies the rule. The actions validate the shape and translate.

// The generated types mark every function argument as required text, but the
// 0010 functions take NULL for "not given" (no finish for a hold, no date).
function orNull(value: string | undefined): string {
  return (value ?? null) as unknown as string;
}

function revalidateRequests(caseId?: string) {
  revalidatePath("/requests");
  revalidatePath("/cases");
  revalidatePath("/cases");
  if (caseId) revalidatePath(`/cases/${caseId}`);
  revalidatePath("/", "layout"); // the menu's waiting count
}

export async function requestChange(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = requestChangeSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "case_request",
      p_max: 30,
      p_window_seconds: 3600,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();

    const { error } = await supabase.rpc("request_case_change", {
      p_case_id: parsed.data.caseId,
      p_kind: parsed.data.kind,
      p_finish: orNull(parsed.data.finish),
      p_new_date: orNull(parsed.data.newDate),
      p_reason: parsed.data.reason,
    });
    if (error) throw toRuleError(error);
    revalidateRequests(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** A PM sends a figure below the month's start to the admin (plan 068 step 2). */
export async function requestLowerPoc(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = lowerPocSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "case_request",
      p_max: 30,
      p_window_seconds: 3600,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();

    const { error } = await supabase.rpc("request_lower_poc", {
      p_case_id: parsed.data.caseId,
      p_poc: Math.round(parsed.data.percent * 100) / 10000,
      p_reason: parsed.data.reason,
    });
    if (error) throw toRuleError(error);
    revalidateRequests(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** A PM's own hold or resume. The database checks the case is theirs (pm_set_hold). */
export async function setHold(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("project_manager");
    const parsed = setHoldSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "case_hold",
      p_max: 60,
      p_window_seconds: 3600,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();
    const { error } = await supabase.rpc("pm_set_hold", {
      p_case_id: parsed.data.caseId,
      p_on: parsed.data.on,
      p_reason: parsed.data.reason,
    });
    if (error) throw toRuleError(error);
    revalidateRequests(parsed.data.caseId);
    revalidatePath("/attention");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function withdrawRequest(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = withdrawRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("withdraw_case_request", {
      p_request_id: parsed.data.requestId,
    });
    if (error) throw toRuleError(error);
    revalidateRequests();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function decideRequest(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = decideRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("decide_case_request", {
      p_request_id: parsed.data.requestId,
      p_approve: parsed.data.approve,
      p_finish: orNull(parsed.data.finish),
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateRequests();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function adminChange(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = adminChangeSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_case_change", {
      p_case_id: parsed.data.caseId,
      p_kind: parsed.data.kind,
      p_finish: orNull(parsed.data.finish),
      p_new_date: orNull(parsed.data.newDate),
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateRequests(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { RateLimitedError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { log } from "@/lib/log";
import { toRuleError } from "@/lib/rule-error";
import { listTemplateRows, type TemplateRow } from "./queries";
import {
  contractorMonthSchema,
  overrideContractorSchema,
  progressUploadSchema,
  type ProgressPreview,
} from "./schema";
import type { ReviewLine } from "./review-sheet";

// Every write is a 0018 database function that re-checks the admin (and, for
// targets, that the month is not issued yet).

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
  revalidatePath("/contractor-targets");
}

/**
 * The lines of the "contractor invoices review" download (plan 074): one per
 * contractor agreement of a works case, both streams, with the progress the
 * PM has recorded now. A read: the caller's own rules decide which cases
 * (0079 contractor_review_sheet), nothing is changed.
 */
export async function contractorReviewRows(): Promise<Result<ReviewLine[]>> {
  try {
    await requireUser();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("contractor_review_sheet");
    if (error) throw toRuleError(error);
    return toResult((data ?? []) as ReviewLine[]);
  } catch (err) {
    return fromError(err);
  }
}

/** The open agreements, for the browser to write the progress template. */
export async function progressTemplateRows(): Promise<Result<TemplateRow[]>> {
  try {
    await requireRole("admin");
    return toResult(await listTemplateRows());
  } catch (err) {
    return fromError(err);
  }
}

export async function previewContractorProgress(input: unknown): Promise<Result<ProgressPreview>> {
  try {
    await requireRole("admin");
    const data = parse(progressUploadSchema, input);
    const supabase = await createClient();
    const { data: preview, error } = await supabase.rpc("contractor_progress_preview", {
      p_rows: data.rows,
    });
    if (error) throw toRuleError(error);
    return toResult(preview as unknown as ProgressPreview);
  } catch (err) {
    return fromError(err);
  }
}

export async function applyContractorProgress(
  input: unknown,
): Promise<Result<{ progress_changed: number; engineers_changed: number }>> {
  try {
    await requireRole("admin");
    const data = parse(progressUploadSchema, input);
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "contractor-progress",
      p_max: 10,
      p_window_seconds: 60,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();
    const { data: result, error } = await supabase.rpc("contractor_progress_apply", {
      p_file_name: data.fileName,
      p_rows: data.rows,
    });
    if (error) throw toRuleError(error);
    log.info("contractor progress uploaded", { file: data.fileName, rows: data.rows.length });
    refresh();
    return toResult(result as unknown as { progress_changed: number; engineers_changed: number });
  } catch (err) {
    return fromError(err);
  }
}

export async function generateContractorTargets(
  input: unknown,
): Promise<Result<{ agreements: number }>> {
  try {
    await requireRole("admin");
    const data = parse(contractorMonthSchema, input);
    const supabase = await createClient();
    const { data: count, error } = await supabase.rpc("generate_contractor_targets", {
      p_month: data.month,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult({ agreements: Number(count ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

export async function overrideContractorTarget(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(overrideContractorSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("override_contractor_target", {
      p_month: data.month,
      p_agreement_id: data.agreementId,
      // empty goes back to the proposal; the generated types say number, NULL is meant
      p_pct: (data.percent === "" ? null : data.percent / 100) as unknown as number,
      p_note: data.note,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function issueContractorTargets(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const data = parse(contractorMonthSchema, input);
    const supabase = await createClient();
    const { error } = await supabase.rpc("issue_contractor_targets", { p_month: data.month });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

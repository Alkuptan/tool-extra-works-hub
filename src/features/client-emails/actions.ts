"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import {
  markSentSchema,
  saveKeyPointsSchema,
  saveTemplateSchema,
  setClientEmailSchema,
  surveyLinkSchema,
  undoSentSchema,
} from "./schema";

// The email itself is built in the PM's browser (render.ts) and sent from
// their Outlook. These actions record the outcome (0015 functions) and let the
// admin keep the templates.

function refresh() {
  revalidatePath("/emails");
  revalidatePath("/cases");
  revalidatePath("/cases", "layout");
  revalidatePath("/", "layout"); // the menu's due count
}

// The generated types mark every argument required; NULL means "not given".
const orNull = <T>(v: T | undefined) => (v ?? null) as unknown as T;

export async function markEmailSent(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = markSentSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const d = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase.rpc("mark_email_sent", {
      p_kind: d.kind,
      p_case_ids: d.caseIds,
      p_sent_to: orNull(d.sentTo),
      p_key_points: orNull(d.keyPoints?.filter((p) => p)),
      p_completion: orNull(d.completion),
      p_attachment: orNull(d.attachmentPath),
      p_sent_on: d.sentOn,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function undoEmailSent(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = undoSentSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("undo_email_sent", {
      p_id: parsed.data.id,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    refresh();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function saveTemplate(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveTemplateSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("email_templates")
      .update({
        subject: parsed.data.subject,
        body: parsed.data.body,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("kind", parsed.data.kind);
    if (error) throw error;
    revalidatePath("/email-templates");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function saveKeyPoints(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveKeyPointsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.from("welcome_key_points").upsert({
      scope: parsed.data.scope === "*" ? "*" : parsed.data.scope.toLowerCase(),
      points: parsed.data.points,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    revalidatePath("/email-templates");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function setSurveyLink(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = surveyLinkSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_survey_link", { p_link: parsed.data.link });
    if (error) throw toRuleError(error);
    revalidatePath("/email-templates");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * The client's email, saved from the case's Client emails tab by the admin or
 * whoever holds the case. The database rule decides who may and where it is
 * kept (the unit when it is in Units, else the case): set_case_client_email.
 */
export async function setClientEmail(input: unknown): Promise<Result<{ cases: number }>> {
  try {
    await requireUser();
    const parsed = setClientEmailSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_case_client_email", {
      p_case_id: parsed.data.caseId,
      p_emails: parsed.data.emails,
      p_note: orNull<string>(undefined),
    });
    if (error) throw toRuleError(error);
    refresh();
    revalidatePath("/newsletters", "layout");
    revalidatePath("/units");
    return toResult({ cases: Number(data ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

"use server";

/**
 * Changing the covering email's wording and its CC rules.
 *
 * Admin-only, and for the same reason the design masters are: one edit here
 * changes the email for all 317 units. The canonical envelope
 * (docs/template/RULES.md rule 4) with RLS as the backstop underneath.
 *
 * Nothing in this file sends mail. There is no mail transport in this tool — see
 * docs/PROJECT.md, "Sending the newsletter email to clients".
 */

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { RateLimitedError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { saveMailSettingsSchema } from "./schema";

/** Generous for a person maintaining a list, tight enough to stop a runaway script. */
async function checkEditRate(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: "mail-settings",
    p_max: 60,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

/** The wording every unit shares. */
export async function saveMailSettings(input: unknown): Promise<Result<null>> {
  try {
    const parsed = saveMailSettingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const user = await requireRole("admin");
    const supabase = await createClient();
    await checkEditRate(supabase);

    const { error } = await supabase
      .from("mail_settings")
      .update({
        subject_template: parsed.data.subjectTemplate,
        body_template: parsed.data.bodyTemplate,
        image_width_px: parsed.data.imageWidthPx,
        signature_html: parsed.data.signature.trim() || null,
        updated_by: user.id,
      })
      .eq("id", true);
    if (error) throw error;

    revalidatePath("/newsletters/mail");
    revalidatePath("/newsletters/units");
    // The composed message is shown on each unit's own page, which "/newsletters/units"
    // does not cover — the dynamic children need the route pattern.
    revalidatePath("/newsletters/units/[id]", "page");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

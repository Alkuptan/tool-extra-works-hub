"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { RateLimitedError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { log } from "@/lib/log";
import { toRuleError } from "@/lib/rule-error";

const createSchema = z.object({
  label: z.string().trim().min(2, "Name the team (2 characters at least).").max(80),
  includeFinance: z.boolean(),
});
const revokeSchema = z.object({ id: z.guid() });

/** A new data feed link. The key comes back once, here; only its fingerprint is kept. */
export async function createFeedKey(input: unknown): Promise<Result<{ key: string }>> {
  try {
    await requireRole("admin");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: allowed, error: rateError } = await supabase.rpc("check_rate_limit", {
      p_scope: "feed-key",
      p_max: 10,
      p_window_seconds: 60,
    });
    if (rateError) throw rateError;
    if (!allowed) throw new RateLimitedError();
    const { data, error } = await supabase.rpc("create_feed_key", {
      p_label: parsed.data.label,
      p_include_finance: parsed.data.includeFinance,
    });
    if (error) throw toRuleError(error);
    log.info("data feed link created", { label: parsed.data.label });
    revalidatePath("/data-feeds");
    return toResult({ key: (data as { key: string }).key });
  } catch (err) {
    return fromError(err);
  }
}

export async function revokeFeedKey(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = revokeSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("revoke_feed_key", { p_id: parsed.data.id });
    if (error) throw toRuleError(error);
    revalidatePath("/data-feeds");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

import "server-only";

/**
 * The checks every newsletter write starts with: signed in, allowed on this
 * unit (asked of the database, the rule RLS applies), not hammering the
 * server. And the one way the per-unit settings are written.
 */

import { requireUser, type Profile } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, NotFoundError, RateLimitedError } from "@/lib/errors";
import type { TablesInsert } from "@/lib/supabase/database.types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export async function checkEditRate(supabase: Supabase, scope = "unit-edit", max = 60) {
  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_scope: scope,
    p_max: max,
    p_window_seconds: 60,
  });
  if (error) throw error;
  if (!allowed) throw new RateLimitedError();
}

/** Signed in, the unit exists, and this person may change its newsletter. */
export async function assertCanWriteUnit(
  unitId: string,
): Promise<{ supabase: Supabase; unitId: string; user: Profile }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: unit, error } = await supabase
    .from("units")
    .select("id")
    .eq("id", unitId)
    .maybeSingle();
  if (error) throw error;
  if (!unit) throw new NotFoundError("That unit no longer exists.");
  const { data: allowed, error: checkError } = await supabase.rpc("can_write_nl_unit", {
    p_unit_id: unitId,
  });
  if (checkError) throw checkError;
  if (!allowed) throw new ForbiddenError();
  return { supabase, unitId, user };
}

/** The unit a case belongs to, when the signed-in person may change it. */
export async function assertCanWriteCase(
  caseId: string,
): Promise<{ supabase: Supabase; unitId: string; user: Profile }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("newsletter_quotations")
    .select("id, unit_id")
    .eq("id", caseId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.unit_id) throw new NotFoundError("That case is not on a newsletter.");
  const { data: allowed, error: checkError } = await supabase.rpc("can_write_case", {
    p_case_id: caseId,
  });
  if (checkError) throw checkError;
  if (!allowed) throw new ForbiddenError();
  return { supabase, unitId: data.unit_id, user };
}

/** Write some of a unit's newsletter settings, creating its row the first time. */
export async function saveUnitSettings(
  supabase: Supabase,
  unitId: string,
  patch: Omit<TablesInsert<"newsletter_units">, "unit_id">,
) {
  const { error } = await supabase
    .from("newsletter_units")
    .upsert({ unit_id: unitId, ...patch }, { onConflict: "unit_id" });
  if (error) throw error;
}

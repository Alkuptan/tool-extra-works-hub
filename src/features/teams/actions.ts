"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { deleteTeamSchema, saveMainCcSchema, saveTeamSchema, setZoneTeamSchema } from "./schema";
import { zoneKey } from "./zones";

// Teams and the CC list decide who is copied on every email the tool
// prepares. Admin only; RLS on `teams` and `app_settings` says the same.

function revalidateEmails() {
  revalidatePath("/project-managers");
  revalidatePath("/cases", "layout");
  revalidatePath("/newsletters", "layout");
}

export async function saveTeam(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveTeamSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, name, leaderName, leaderEmail } = parsed.data;
    const row = {
      name,
      leader_name: leaderName || null,
      leader_email: leaderEmail ? leaderEmail.toLowerCase() : null,
      updated_by: user.id,
    };
    const supabase = await createClient();
    if (id) {
      // PMs carry the team's name, so a rename is carried to them
      const { data: before, error: readError } = await supabase
        .from("teams")
        .select("name")
        .eq("id", id)
        .maybeSingle();
      if (readError) throw toRuleError(readError);
      const { error } = await supabase.from("teams").update(row).eq("id", id);
      if (error) throw toRuleError(error);
      if (before && before.name !== name) {
        const { error: pmError } = await supabase
          .from("project_managers")
          .update({ team: name })
          .eq("team", before.name);
        if (pmError) throw toRuleError(pmError);
      }
    } else {
      const { error } = await supabase.from("teams").insert(row);
      if (error) {
        if (error.code === "23505") throw new ValidationError(null, "That team already exists.");
        throw toRuleError(error);
      }
    }
    revalidateEmails();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function deleteTeam(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = deleteTeamSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data: team, error: readError } = await supabase
      .from("teams")
      .select("name")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (readError) throw toRuleError(readError);
    if (team) {
      const { count, error: countError } = await supabase
        .from("project_managers")
        .select("id", { count: "exact", head: true })
        .eq("team", team.name);
      if (countError) throw toRuleError(countError);
      if ((count ?? 0) > 0) {
        throw new ValidationError(
          null,
          `${count} PM${count === 1 ? " is" : "s are"} in ${team.name}. Move them to another team first.`,
        );
      }
      const { error } = await supabase.from("teams").delete().eq("id", parsed.data.id);
      if (error) throw toRuleError(error);
    }
    revalidateEmails();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function saveMainCc(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveMainCcSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("app_settings")
      .update({ value: parsed.data.emails, updated_by: user.id })
      .eq("key", "email_cc");
    if (error) throw toRuleError(error);
    revalidateEmails();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * The team of a zone (plan 049): a case with no PM in that zone belongs to the
 * team and its leader gives it to a PM. Admin only; `set_zone_team` and the
 * rules on `zone_teams` say the same.
 */
export async function setZoneTeam(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = setZoneTeamSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { zoneName, teamId } = parsed.data;
    const supabase = await createClient();
    if (teamId) {
      const { error } = await supabase.rpc("set_zone_team", {
        p_zone_name: zoneName,
        p_team_id: teamId,
      });
      if (error) throw toRuleError(error);
    } else {
      const key = zoneKey(zoneName);
      if (key) {
        const { error } = await supabase.from("zone_teams").delete().eq("zone_key", key);
        if (error) throw toRuleError(error);
      }
    }
    revalidatePath("/project-managers");
    revalidatePath("/cases", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

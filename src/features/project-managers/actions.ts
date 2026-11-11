"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { createPmSchema, updatePmSchema } from "./schema";

// The PM list is separate from logins: a former PM stays as an inactive record
// so history keeps their name. RLS (0006) lets only admins write this table.

export async function createProjectManager(input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireRole("admin");
    const parsed = createPmSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("project_managers")
      .insert({
        name: parsed.data.name,
        team: parsed.data.team || null,
        work_email: parsed.data.workEmail || null,
      })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/project-managers");
    return toResult({ id: data.id });
  } catch (err) {
    return fromError(err);
  }
}

export async function updateProjectManager(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = updatePmSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, name, team, workEmail, isActive, profileId } = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase
      .from("project_managers")
      .update({
        name,
        team: team || null,
        work_email: workEmail || null,
        is_active: isActive,
        profile_id: profileId || null,
      })
      .eq("id", id);
    if (error) throw error;
    revalidatePath("/project-managers");
    revalidatePath("/assignments");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

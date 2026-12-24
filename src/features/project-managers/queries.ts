import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type PmOverview = Tables<"pm_overview">;

export async function listProjectManagers(): Promise<PmOverview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pm_overview")
    .select("*")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Active PMs, for the assign dropdowns. The "Legacy (no record)" entry is left out. */
export async function listActivePmOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_managers")
    .select("id, name")
    .eq("is_active", true)
    .eq("is_legacy", false)
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Every PM, active or not, for the handover "from" list and the case filter. */
export async function listAllPmOptions(): Promise<
  { id: string; name: string; is_active: boolean }[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("project_managers")
    .select("id, name, is_active")
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/**
 * PMs who hold at least one open case, for the All cases filter. A PM named
 * in `keep` (the one already chosen) stays even with none.
 */
export async function listPmsWithOpenCases(keep?: string): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pm_overview")
    .select("id, name, open_cases")
    .order("name", { ascending: true });
  if (error) throw error;
  return withOpenCases(data ?? [], keep);
}

/** The PMs who hold an open case (and the one chosen in the filter). Shared with the cases list's frame. */
export function withOpenCases(
  rows: { id: string | null; name: string | null; open_cases: number | null }[],
  // the PMs named in the filter (one id, or the filter's text with several)
  keep?: string,
): { id: string; name: string }[] {
  return rows
    .filter(
      (pm) => (pm.open_cases ?? 0) > 0 || (keep !== undefined && pm.id && keep.includes(pm.id)),
    )
    .map((pm) => ({ id: pm.id as string, name: pm.name as string }));
}

/** Logins with the project-manager role, to link to a PM record. */
export async function listPmLogins(): Promise<
  Pick<Tables<"profiles">, "id" | "full_name" | "email">[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .eq("role", "project_manager")
    .eq("is_active", true)
    .order("full_name", { ascending: true });
  if (error) throw error;
  return data;
}

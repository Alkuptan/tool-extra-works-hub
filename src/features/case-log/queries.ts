import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type LogEntry = Tables<"case_log"> & {
  pm: Pick<Tables<"project_managers">, "name"> | null;
  author: Pick<Tables<"profiles">, "full_name"> | null;
};

/**
 * The unit's log, newest first, without removed entries. RLS: admins and
 * viewers see all; a PM sees the entries recorded on cases they hold.
 */
export async function listUnitLog(unitCode: string): Promise<LogEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("case_log")
    .select(
      "*, pm:project_managers!case_log_pm_id_fkey(name), author:profiles!case_log_created_by_fkey(full_name)",
    )
    .eq("unit_code", unitCode)
    .is("removed_at", null)
    .order("logged_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as unknown as LogEntry[];
}

import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CcContext } from "./cc";

export type Team = {
  id: string;
  name: string;
  leaderName: string | null;
  leaderEmail: string | null;
};

export async function listTeams(): Promise<Team[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .select("id, name, leader_name, leader_email")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    leaderName: t.leader_name,
    leaderEmail: t.leader_email,
  }));
}

/** The list copied on every email (app_settings 'email_cc'). */
export async function getMainCc(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "email_cc")
    .maybeSingle();
  if (error) throw error;
  const value = data?.value;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/** Everything `ccFor` needs. Anyone signed in may read it (RLS), to prepare an email. */
export async function getCcContext(): Promise<CcContext> {
  const supabase = await createClient();
  const [teams, mainCc, pms] = await Promise.all([
    listTeams(),
    getMainCc(),
    supabase.from("project_managers").select("name, team, work_email"),
  ]);
  if (pms.error) throw pms.error;
  return {
    mainCc,
    teams: teams.map((t) => ({ name: t.name, leaderEmail: t.leaderEmail })),
    pms: (pms.data ?? []).map((p) => ({ name: p.name, team: p.team, workEmail: p.work_email })),
  };
}

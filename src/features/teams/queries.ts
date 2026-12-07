import "server-only";
import { cache } from "react";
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

/** Whose cases the signed-in PM reads: their own, and their team's when they lead one. */
export type PmScope = {
  /** The PM record of the person signed in (null for admins and viewers). */
  ownPmId: string | null;
  ownName: string | null;
  /** True when they lead a team: they read their team mates' cases too (0044). */
  leads: boolean;
};

/** Asked of the database (`my_pm_scope`, 0044): the lists the read rules use. Once per page view. */
export const myPmScope = cache(async (): Promise<PmScope> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_pm_scope");
  if (error) throw error;
  const scope = (data ?? {}) as {
    own_pm_id?: string | null;
    own_name?: string | null;
    leads?: boolean;
  };
  return {
    ownPmId: scope.own_pm_id ?? null,
    ownName: scope.own_name ?? null,
    leads: scope.leads === true,
  };
});

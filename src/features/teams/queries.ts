import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CcContext } from "./cc";
import type { ZoneTeams } from "./zones";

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
  /** Their own PM record and their team mates': who a leader may give a case to (0054). */
  pmIds: string[];
  /** The teams they lead: they assign in those teams' zones. */
  ledTeamIds: string[];
  /** The teams they belong to or lead: they read and work on those zones' unassigned cases (0070). */
  teamIds: string[];
};

/** Asked of the database (`my_pm_scope`, 0044): the lists the read rules use. Once per page view. */
export const myPmScope = cache(async (): Promise<PmScope> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_pm_scope");
  if (error) throw error;
  return toPmScope(data);
});

/** What `my_pm_scope` answers, as the tool reads it. Shared with the case page's one read. */
export function toPmScope(raw: unknown): PmScope {
  const scope = (raw ?? {}) as {
    own_pm_id?: string | null;
    own_name?: string | null;
    leads?: boolean;
    pm_ids?: string[];
    led_team_ids?: string[];
    team_ids?: string[];
  };
  return {
    ownPmId: scope.own_pm_id ?? null,
    ownName: scope.own_name ?? null,
    leads: scope.leads === true,
    pmIds: scope.pm_ids ?? [],
    ledTeamIds: scope.led_team_ids ?? [],
    teamIds: scope.team_ids ?? [],
  };
}

/** Team name by zone, for "Unassigned · Team 1" on the lists. A short table everyone reads. */
export const getZoneTeams = cache(async (): Promise<ZoneTeams> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("zone_teams").select("zone_key, team:teams(name)");
  if (error) throw error;
  const map: ZoneTeams = {};
  for (const row of data ?? []) if (row.team?.name) map[row.zone_key] = row.team.name;
  return map;
});

export type ZoneRow = {
  key: string;
  name: string;
  openCases: number;
  allCases: number;
  teamId: string | null;
};

/** Every zone and sector name the works cases carry, for the admin's Zones card. */
export async function listZoneNames(): Promise<ZoneRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_zone_names");
  if (error) throw error;
  return (data ?? [])
    .map((z) => ({
      key: z.zone_key,
      name: z.zone_name,
      openCases: z.open_cases,
      allCases: z.all_cases,
      teamId: z.team_id,
    }))
    .sort((a, b) => b.openCases - a.openCases || a.name.localeCompare(b.name));
}

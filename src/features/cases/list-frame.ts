import "server-only";
import { createClient } from "@/lib/supabase/server";
import { withOpenCases } from "@/features/project-managers/queries";
import { toPmScope, type PmScope } from "@/features/teams/queries";
import type { ZoneTeams } from "@/features/teams/zones";
import { toLegacyRule, type LegacyRule } from "./queries";

/** What stands around the cases list: the filters' choices and who may do what. */
export type CasesListFrame = {
  scope: PmScope;
  zoneTeams: ZoneTeams;
  /** The PMs who hold an open case, for the PM filter (and the one chosen). */
  pms: { id: string; name: string }[];
  /** Active PMs a case can be given to; empty when not asked for. */
  assignable: { id: string; name: string }[];
  legacyRule: LegacyRule;
  contractors: string[];
  /** The zones (projects) of the cases the caller may read, one name each. */
  zones: string[];
};

/**
 * One read for the cases list's frame (`cases_list_frame`, 0067, plan 061):
 * six separate reads before (`myPmScope`, `getZoneTeams`,
 * `listPmsWithOpenCases`, `listActivePmOptions`, `getLegacyRule`,
 * `listCaseContractors`; the zones were added in 0075), which other screens still use: change a part here
 * and in the function together. `keepPm`: the PM chosen in the filter stays
 * in its list even with no open case.
 */
export async function getCasesListFrame(options: {
  pms: boolean;
  keepPm?: string;
}): Promise<CasesListFrame> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cases_list_frame", { p_pms: options.pms });
  if (error) throw error;
  const raw = (data ?? {}) as {
    scope?: unknown;
    zone_teams?: ZoneTeams;
    pms_open?: { id: string | null; name: string | null; open_cases: number | null }[];
    pms_active?: { id: string; name: string }[];
    settings?: { key: string; value: unknown }[];
    contractors?: string[];
    zones?: string[];
  };
  return {
    scope: toPmScope(raw.scope),
    zoneTeams: raw.zone_teams ?? {},
    pms: withOpenCases(raw.pms_open ?? [], options.keepPm),
    assignable: raw.pms_active ?? [],
    legacyRule: toLegacyRule(raw.settings ?? []),
    contractors: raw.contractors ?? [],
    zones: raw.zones ?? [],
  };
}

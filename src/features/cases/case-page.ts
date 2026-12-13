import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CaseHold, CaseRequest, HoldTotals } from "@/features/requests/queries";
import { monthTargetOf } from "@/features/targets/queries";
import { toPmScope, type PmScope } from "@/features/teams/queries";
import type { ZoneTeams } from "@/features/teams/zones";
import {
  toUnitCases,
  type AssignmentWithPm,
  type CaseLink,
  type CaseOverview,
  type CaseSource,
  type UnitCase,
} from "./queries";
import type { CaseLinkRelation } from "./schema";

/** Everything a case page needs from the case's id, read together. */
export type CasePage = {
  /** Where the figures came from: asked once, passed on to the page's other reads. */
  source: CaseSource;
  /** Null: no such case, or one this person may not see. */
  c: CaseOverview | null;
  unitCases: UnitCase[];
  holds: boolean;
  scope: PmScope;
  zoneTeams: ZoneTeams;
  /** Active PMs to give the case to; empty when not asked for. */
  pms: { id: string; name: string }[];
  assignments: AssignmentWithPm[];
  monthTarget: { pct: number | null; egp: number | null; issued: boolean } | null;
  /** The first tab's parts; empty when another tab is open. */
  requests: CaseRequest[];
  holdRecords: CaseHold[];
  holdTotals: HoldTotals | null;
  caseLink: CaseLink | null;
  followers: { id: string; caseRef: string }[];
};

type Raw = {
  saved?: boolean;
  case?: CaseOverview | null;
  unit_cases?: Parameters<typeof toUnitCases>[0];
  holds?: boolean;
  scope?: unknown;
  zone_teams?: ZoneTeams;
  pms?: { id: string; name: string }[];
  assignments?: AssignmentWithPm[];
  target_month?: { generation: number; status: string } | null;
  targets?: Parameters<typeof monthTargetOf>[1];
  link?: {
    predecessor_id: string;
    relation: string;
    lag_days: number;
    predecessor?: { case_ref: string | null; scope_of_work: string | null } | null;
  } | null;
  followers?: { id: string | null; case_ref: string | null }[];
  requests?: CaseRequest[];
  hold_rows?: CaseHold[];
  hold_totals?: HoldTotals | null;
};

/**
 * One read for a case page (`case_page`, 0066, plan 061): the case, who holds
 * it, its assignments, the PM list, the zones' teams, the month's target, the
 * unit's other cases and, on the first tab (`work`), its requests, holds and
 * sequence of works. The same rows as the separate reads (`getCase`,
 * `listAssignments`, …), which other screens still use: change a part here
 * and in the function together. The caller's read rules decide every part.
 */
export async function getCasePage(
  id: string,
  month: string,
  options: { work: boolean; pms: boolean },
): Promise<CasePage> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("case_page", {
    p_id: id,
    p_month: month,
    p_work: options.work,
    p_pms: options.pms,
  });
  if (error) throw error;
  const raw = (data ?? {}) as Raw;
  const link = raw.link ?? null;
  return {
    source: raw.saved === true ? "case_saved" : "case_overview",
    c: raw.case ?? null,
    unitCases: toUnitCases(raw.unit_cases ?? []),
    holds: raw.holds === true,
    scope: toPmScope(raw.scope),
    zoneTeams: raw.zone_teams ?? {},
    pms: raw.pms ?? [],
    assignments: raw.assignments ?? [],
    monthTarget: monthTargetOf(raw.target_month ?? null, raw.targets ?? []),
    requests: raw.requests ?? [],
    holdRecords: raw.hold_rows ?? [],
    holdTotals: raw.hold_totals ?? null,
    caseLink: link
      ? {
          predecessorId: link.predecessor_id,
          predecessorRef: link.predecessor?.case_ref ?? "another case",
          predecessorScope: link.predecessor?.scope_of_work ?? null,
          relation: link.relation as CaseLinkRelation,
          lagDays: link.lag_days,
        }
      : null,
    followers: (raw.followers ?? []).flatMap((row) =>
      row.id ? [{ id: row.id, caseRef: row.case_ref ?? "" }] : [],
    ),
  };
}

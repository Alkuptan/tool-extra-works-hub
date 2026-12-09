// A team per zone (plan 049, 0054). No server-only code: the cases list
// draws rows in the browser too.

/** A zone's name as the tool matches it: capitals and extra spaces aside. The database twin is zone_key(). */
export function zoneKey(name: string | null | undefined): string | null {
  const key = (name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return key || null;
}

/** Team name by zone key, as the screens carry it. */
export type ZoneTeams = Record<string, string>;

/** The team of a case nobody holds: by its zone, then by its iGouna sector. */
export function zoneTeamName(
  zoneTeams: ZoneTeams,
  zone: string | null | undefined,
  sector: string | null | undefined,
): string | null {
  const byZone = zoneKey(zone);
  if (byZone && zoneTeams[byZone]) return zoneTeams[byZone];
  const bySector = zoneKey(sector);
  if (bySector && zoneTeams[bySector]) return zoneTeams[bySector];
  return null;
}

/** What the PM column says for a case with no PM. */
export function unassignedLabel(team: string | null): string {
  return team ? `Unassigned · ${team}` : "Unassigned";
}

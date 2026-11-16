/**
 * Who is copied on an email the tool prepares — one rule for every email
 * (welcome, handover, newsletter):
 *
 *   the leader of the PM's team  +  the list copied on everything.
 *
 * Team mates are not copied on each other's emails, and a leader is not
 * copied on their own. Pure, so the rule is unit-tested.
 */

export type CcContext = {
  /** Copied on every email. */
  mainCc: string[];
  teams: { name: string; leaderEmail: string | null }[];
  pms: { name: string; team: string | null; workEmail: string | null }[];
};

const key = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase();

/** "A / B" as the register writes several PMs on one case. */
export function splitPmNames(pmNames: string | null | undefined): string[] {
  return (pmNames ?? "")
    .split(" / ")
    .map((name) => name.trim())
    .filter(Boolean);
}

export function ccFor(
  pmNames: string | null | undefined,
  context: CcContext,
): { cc: string[]; leaders: string[]; leaderMissing: boolean } {
  const names = splitPmNames(pmNames);
  const leaders: string[] = [];
  let leaderMissing = false;
  for (const name of names) {
    const pm = context.pms.find((p) => key(p.name) === key(name));
    const team = pm?.team ? context.teams.find((t) => key(t.name) === key(pm.team)) : undefined;
    const leader = team?.leaderEmail?.trim();
    if (!leader) {
      leaderMissing = true;
      continue;
    }
    // a leader sending their own email is not copied on it
    if (names.length === 1 && key(leader) === key(pm?.workEmail)) continue;
    leaders.push(leader);
  }
  const seen = new Set<string>();
  const unique = (list: string[]) =>
    list
      .map((address) => address.trim())
      .filter((address) => address && !seen.has(key(address)) && Boolean(seen.add(key(address))));
  const uniqueLeaders = unique(leaders);
  const cc = [...uniqueLeaders, ...unique(context.mainCc)];
  return { cc, leaders: uniqueLeaders, leaderMissing: names.length > 0 && leaderMissing };
}

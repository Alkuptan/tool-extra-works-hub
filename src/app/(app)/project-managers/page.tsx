import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PmTable } from "@/features/project-managers/components/pm-table";
import { listPmLogins, listProjectManagers } from "@/features/project-managers/queries";
import { TeamsCard } from "@/features/teams/components/teams-card";
import { ZonesCard } from "@/features/teams/components/zones-card";
import { getMainCc, listTeams, listZoneNames } from "@/features/teams/queries";

export default async function ProjectManagersPage() {
  await requireRolePage("admin");
  const [pms, logins, teams, mainCc, zones] = await Promise.all([
    listProjectManagers(),
    listPmLogins(),
    listTeams(),
    getMainCc(),
    listZoneNames(),
  ]);
  const members: Record<string, string[]> = {};
  for (const pm of pms) {
    if (!pm.team || !pm.name || !pm.is_active) continue;
    (members[pm.team] ??= []).push(pm.name);
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Project managers"
        description="Everyone who has held a case. Only PMs with a linked login can sign in and see their cases."
      />
      <Card>
        <CardHeader>
          <CardTitle>Teams and email copies</CardTitle>
          <CardDescription>
            Every email the tool prepares (welcome, handover, newsletter) copies the leader of the
            PM&apos;s team and the list below. Team mates are not copied on each other&apos;s
            emails.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TeamsCard teams={teams} mainCc={mainCc} members={members} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Zones</CardTitle>
          <CardDescription>
            Choose the team of each zone. A running case with no PM in that zone then belongs to the
            team: its team leader sees it on their list and gives it to one of their PMs. A zone
            with no team stays with you. Cases that already have a PM are not touched. The names are
            the zones and iGouna sectors the cases carry; a case is matched by its zone first, then
            its sector.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ZonesCard zones={zones} teams={teams} />
        </CardContent>
      </Card>
      <PmTable pms={pms} logins={logins} teams={teams.map((t) => t.name)} />
    </div>
  );
}

import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PmTable } from "@/features/project-managers/components/pm-table";
import { listPmLogins, listProjectManagers } from "@/features/project-managers/queries";
import { TeamsCard } from "@/features/teams/components/teams-card";
import { getMainCc, listTeams } from "@/features/teams/queries";

export default async function ProjectManagersPage() {
  await requireRolePage("admin");
  const [pms, logins, teams, mainCc] = await Promise.all([
    listProjectManagers(),
    listPmLogins(),
    listTeams(),
    getMainCc(),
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
      <PmTable pms={pms} logins={logins} teams={teams.map((t) => t.name)} />
    </div>
  );
}

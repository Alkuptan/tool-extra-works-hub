import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { PmTable } from "@/features/project-managers/components/pm-table";
import { listPmLogins, listProjectManagers } from "@/features/project-managers/queries";

export default async function ProjectManagersPage() {
  await requireRolePage("admin");
  const [pms, logins] = await Promise.all([listProjectManagers(), listPmLogins()]);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Project managers"
        description="Everyone who has held a case. Only PMs with a linked login can sign in and see their cases."
      />
      <PmTable pms={pms} logins={logins} />
    </div>
  );
}

import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AssignmentQueue } from "@/features/cases/components/assignment-queue";
import { BulkHandoverForm } from "@/features/cases/components/bulk-handover-form";
import { listUnassignedCases } from "@/features/cases/queries";
import { listActivePmOptions, listProjectManagers } from "@/features/project-managers/queries";

export default async function AssignmentsPage() {
  await requireRolePage("admin");
  const [queue, activePms, allPms] = await Promise.all([
    listUnassignedCases(),
    listActivePmOptions(),
    listProjectManagers(),
  ]);
  const handoverFrom = allPms
    .filter((pm) => pm.id && pm.name && (pm.open_cases ?? 0) > 0)
    .map((pm) => ({ id: pm.id!, name: pm.name!, openCases: pm.open_cases ?? 0 }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments"
        description="Open works cases with no project manager, and handing a PM's cases over."
      >
        <Badge variant={queue.length > 0 ? "destructive" : "secondary"}>
          {queue.length} unassigned
        </Badge>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>Unassigned cases</CardTitle>
          <CardDescription>New invoices arrive here after an import.</CardDescription>
        </CardHeader>
        <CardContent>
          <AssignmentQueue cases={queue} pms={activePms} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Bulk handover</CardTitle>
          <CardDescription>
            Moves every open case of one PM to another. Completed cases stay with the former PM.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BulkHandoverForm from={handoverFrom} to={activePms} />
        </CardContent>
      </Card>
    </div>
  );
}

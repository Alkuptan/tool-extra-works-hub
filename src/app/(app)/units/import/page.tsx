import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { UnitImportForm } from "@/features/units/components/unit-import-form";
import { UNIT_SOURCES, type UnitSource } from "@/features/units/parse";
import { listUnitImports } from "@/features/units/queries";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Cairo",
      })
    : "—";

export default async function UnitImportPage() {
  await requireRolePage("admin");
  const history = await listUnitImports();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Update units from source files"
        description="Upload All Sales, the Inventory sheet, the Client Relations handovers file or Ready Units whenever one has changed."
      >
        <Button asChild variant="outline">
          <Link href="/units">Back to units</Link>
        </Button>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>Upload a file</CardTitle>
          <CardDescription>
            All Sales fills project, area, grace period, contract and delivery dates and sales
            status. Handovers fills the handover notice date, handover date and CR status. Ready
            Units fills the readiness date, QC snag start and PM status. The Inventory sheet adds
            the units being built that are not in the list yet, with their project and area; it
            never replaces a value. Values typed by hand on a unit are never replaced.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UnitImportForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Recent uploads</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applied</TableHead>
                <TableHead>File</TableHead>
                <TableHead>By</TableHead>
                <TableHead className="text-right">Units added</TableHead>
                <TableHead className="text-right">Units changed</TableHead>
                <TableHead className="text-right">Values changed</TableHead>
                <TableHead className="text-right">Kept</TableHead>
                <TableHead className="text-right">Not in list</TableHead>
              </TableRow>
            </TableHeader>
            <SortBody>
              {history.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-16 text-center text-muted-foreground">
                    No unit files uploaded yet.
                  </TableCell>
                </TableRow>
              ) : (
                history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="whitespace-nowrap">{when(h.applied_at)}</TableCell>
                    <TableCell>
                      <div className="font-medium">{UNIT_SOURCES[h.source as UnitSource]}</div>
                      <div className="text-xs text-muted-foreground">{h.file_name}</div>
                    </TableCell>
                    <TableCell>{h.uploader ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.units_added}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.units_changed}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.values_changed}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.values_kept}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.units_unknown}</TableCell>
                  </TableRow>
                ))
              )}
            </SortBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

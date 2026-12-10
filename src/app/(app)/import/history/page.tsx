import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDateTime } from "@/lib/format";
import { REPORT_TYPE_LABELS, type ReportType } from "@/features/imports/parse";
import { listImportBatches } from "@/features/imports/queries";

type Rejected = { invoice_id?: string; agreement_id?: string; reason?: string };

export default async function ImportHistoryPage() {
  await requireRolePage("admin");
  const batches = await listImportBatches();
  return (
    <div className="space-y-6">
      <PageHeader title="Import history" description="Every file uploaded, newest first." />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>File</TableHead>
            <TableHead>Report</TableHead>
            <TableHead>System</TableHead>
            <TableHead>Uploaded</TableHead>
            <TableHead className="text-right">Added</TableHead>
            <TableHead className="text-right">Changed</TableHead>
            <TableHead className="text-right">Unchanged</TableHead>
            <TableHead className="text-right">Rejected</TableHead>
          </TableRow>
        </TableHeader>
        <SortBody>
          {batches.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                Nothing has been imported yet.
              </TableCell>
            </TableRow>
          ) : (
            batches.map((batch) => {
              const rejected = (Array.isArray(batch.rejected) ? batch.rejected : []) as Rejected[];
              const kept = (Array.isArray(batch.overrides_kept) ? batch.overrides_kept : []) as {
                invoice_id?: number;
                field?: string;
                kept?: unknown;
                file?: unknown;
              }[];
              return (
                <TableRow key={batch.id}>
                  <TableCell className="max-w-64">
                    <div className="truncate font-medium" title={batch.file_name}>
                      {batch.file_name}
                    </div>
                    {batch.finished_at ? null : (
                      <div className="text-xs text-destructive">
                        did not finish — upload the file again
                      </div>
                    )}
                    {rejected.length > 0 ? (
                      <details className="text-xs text-muted-foreground">
                        <summary>Rejected rows</summary>
                        <ul className="mt-1 flex flex-col gap-0.5">
                          {rejected.slice(0, 50).map((entry, index) => (
                            <li key={index}>
                              {entry.invoice_id ?? entry.agreement_id ?? "no number"}:{" "}
                              {entry.reason}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                    {kept.length > 0 ? (
                      <details className="text-xs text-amber-700 dark:text-amber-400">
                        <summary>
                          {kept.length} value{kept.length === 1 ? "" : "s"} kept (changed by hand)
                        </summary>
                        <ul className="mt-1 flex flex-col gap-0.5">
                          {kept.slice(0, 100).map((entry, index) => (
                            <li key={index}>
                              {batch.finance_system}-{entry.invoice_id} · {entry.field}: kept{" "}
                              {String(entry.kept ?? "—")}, the file says {String(entry.file ?? "—")}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {REPORT_TYPE_LABELS[batch.report_type as ReportType] ?? batch.report_type}
                  </TableCell>
                  <TableCell>{batch.finance_system}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {batch.uploaded_by_profile?.full_name ?? "—"}
                    <div className="text-muted-foreground">{formatDateTime(batch.uploaded_at)}</div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {batch.rows_added}
                    {batch.auto_assigned > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        {batch.auto_assigned} given to the unit&apos;s PMs
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{batch.rows_changed}</TableCell>
                  <TableCell className="text-right tabular-nums">{batch.rows_unchanged}</TableCell>
                  <TableCell className="text-right tabular-nums">{batch.rows_rejected}</TableCell>
                </TableRow>
              );
            })
          )}
        </SortBody>
      </Table>
    </div>
  );
}

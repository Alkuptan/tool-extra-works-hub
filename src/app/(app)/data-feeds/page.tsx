import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDateTime } from "@/lib/format";
import { CreateFeed } from "@/features/data-feeds/components/create-feed";
import { DownloadWorkbook } from "@/features/data-feeds/components/download-workbook";
import { RevokeFeed } from "@/features/data-feeds/components/revoke-feed";
import { FEED_TABLES, getLastFullCopy, listFeedKeys } from "@/features/data-feeds/queries";
import { fullCopyAge } from "@/features/data-feeds/full-copy";

export const metadata = { title: "Data feeds" };

export default async function DataFeedsPage() {
  await requireRolePage("admin");
  const [keys, note] = await Promise.all([listFeedKeys(), getLastFullCopy()]);
  const age = fullCopyAge(note, new Date());
  const lastCopy = note
    ? { when: formatDateTime(note.at), by: note.by, days: age.days ?? 0, due: age.due }
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data feeds"
        description="Links other teams use to read the tool's data into Excel or Power BI. No client names or emails; never margin or dry cost."
      />

      <Card>
        <CardHeader>
          <CardTitle>Workbook</CardTitle>
          <CardDescription>
            The same data as one Excel file, for anyone who wants a copy rather than a link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DownloadWorkbook lastCopy={lastCopy} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>New link</CardTitle>
          <CardDescription>One link per team, so each can be revoked on its own.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateFeed tables={FEED_TABLES} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How a team uses it</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <strong>Excel:</strong> Data → Get Data → From Other Sources → From Web → paste the link
            → OK → Load. Refresh with Data → Refresh All (or set it to refresh on open).
          </p>
          <p>
            <strong>Power BI:</strong> Get Data → Web → paste the link → OK (Anonymous) → Load.
            Schedule the refresh in the Power BI service as usual.
          </p>
          <p className="text-muted-foreground">
            Each table has its own link: Cases, PM targets, Contractor targets, Units, and — if
            ticked — the monthly finance figures. The data is current at every refresh.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Links</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Team or use</TableHead>
                <TableHead>Finance figures</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead className="text-right">Uses</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <SortBody>
              {keys.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No links yet.
                  </TableCell>
                </TableRow>
              ) : (
                keys.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.label}</TableCell>
                    <TableCell>{k.include_finance ? "Included" : "—"}</TableCell>
                    <TableCell className="text-xs">{formatDateTime(k.created_at)}</TableCell>
                    <TableCell className="text-xs">
                      {k.last_used_at ? formatDateTime(k.last_used_at) : "never"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{k.uses}</TableCell>
                    <TableCell className="text-right">
                      {k.revoked_at ? (
                        <Badge variant="secondary">Revoked {formatDateTime(k.revoked_at)}</Badge>
                      ) : (
                        <RevokeFeed id={k.id} label={k.label} />
                      )}
                    </TableCell>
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

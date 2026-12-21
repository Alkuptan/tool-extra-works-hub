import { PhoneCards } from "@/components/phone-cards";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate, formatDateTime, formatProgress } from "@/lib/format";
import { DecideForm } from "@/features/requests/components/decide-form";
import { FINISH_LABELS, KIND_LABELS } from "@/features/requests/labels";
import { listWaitingRequests } from "@/features/requests/queries";

export default async function RequestsPage() {
  await requireRolePage("admin");
  const requests = await listWaitingRequests();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Requests"
        description="Finish-date, hold and resume requests from PMs, oldest first. Every decision needs a note."
      >
        <Badge variant="secondary">{requests.length} waiting</Badge>
      </PageHeader>
      <PhoneCards>
        <Table className="table-fixed" style={{ minWidth: "1100px" }}>
          <colgroup>
            <col style={{ width: "130px" }} />
            <col style={{ width: "190px" }} />
            <col style={{ width: "220px" }} />
            <col style={{ width: "220px" }} />
            <col style={{ width: "460px" }} />
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead>Case</TableHead>
              <TableHead>Request</TableHead>
              <TableHead>Current finishes</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Decision</TableHead>
            </TableRow>
          </TableHeader>
          <SortBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  Nothing is waiting.
                </TableCell>
              </TableRow>
            ) : (
              requests.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="align-top">
                    <Link href={`/cases/${r.case_id}`} className="font-medium hover:underline">
                      {r.case?.case_ref ?? "Case"}
                    </Link>
                    <div
                      className="truncate text-xs text-muted-foreground"
                      title={r.case?.unit_code ?? ""}
                    >
                      {r.case?.unit_code ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="font-medium">{KIND_LABELS[r.kind]}</div>
                    {r.kind === "finish_date" ? (
                      <div className="text-sm">
                        {FINISH_LABELS[r.finish ?? ""]} → {formatDate(r.new_date)}
                      </div>
                    ) : r.kind === "lower_progress" && r.new_poc !== null ? (
                      <div className="text-sm">
                        {r.case?.poc_current === null || r.case?.poc_current === undefined
                          ? ""
                          : `${formatProgress(r.case.poc_current)} → `}
                        {formatProgress(r.new_poc)}
                      </div>
                    ) : null}
                    <div className="truncate text-xs text-muted-foreground">
                      {r.requester?.full_name ?? "—"}, {formatDateTime(r.requested_at)}
                    </div>
                  </TableCell>
                  <TableCell className="align-top text-sm">
                    <div>Max planned {formatDate(r.case?.max_planned)}</div>
                    <div>Max contractual {formatDate(r.case?.max_contractual)}</div>
                  </TableCell>
                  <TableCell className="align-top whitespace-normal text-sm">{r.reason}</TableCell>
                  <TableCell className="align-top">
                    <DecideForm requestId={r.id} kind={r.kind} askedFinish={r.finish} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </SortBody>
        </Table>
      </PhoneCards>
    </div>
  );
}

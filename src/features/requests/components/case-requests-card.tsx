import { PhoneCards } from "@/components/phone-cards";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate, formatDateTime, formatProgress } from "@/lib/format";
import { FINISH_LABELS, KIND_LABELS, REQUEST_STATUS_LABELS } from "../labels";
import type { CaseHold, CaseRequest, HoldTotals } from "../queries";
import { AdminChangeForm } from "./admin-change-form";
import { DecideForm } from "./decide-form";
import { HoldForm } from "./hold-form";
import { RequestForm } from "./request-form";
import { WithdrawButton } from "./withdraw-button";

function describe(r: CaseRequest): string {
  if (r.kind === "finish_date") {
    const finish = FINISH_LABELS[r.approved_finish ?? r.finish ?? ""] ?? "";
    return `${finish} → ${formatDate(r.new_date)}`;
  }
  if (r.kind === "lower_progress") {
    return r.new_poc === null ? "" : `to ${formatProgress(r.new_poc)}`;
  }
  if (r.kind === "hold") {
    return r.approved_finish ? `Moves: ${FINISH_LABELS[r.approved_finish]}` : "";
  }
  return r.hold_days !== null ? `${r.hold_days} days on hold` : "";
}

/** Finish-date requests, holds and their history on the case page. */
export function CaseRequestsCard({
  caseId,
  status,
  requests,
  holds,
  totals,
  userId,
  canAsk,
  canHold = false,
  isAdmin,
  aside,
}: {
  caseId: string;
  status: string;
  requests: CaseRequest[];
  holds: CaseHold[];
  totals: HoldTotals | null;
  userId: string;
  /** The PM holds this open works case. */
  canAsk: boolean;
  /** That PM may put it on hold or take it off themselves (not the admin, who has their own form). */
  canHold?: boolean;
  isAdmin: boolean;
  /** The notes of the case, shown beside the hold in the same box. */
  aside?: React.ReactNode;
}) {
  const waiting = requests.find((r) => r.status === "waiting") ?? null;
  const onHold = status === "hold";
  const openHold = holds.find((h) => !h.ended_on) ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status, notes and hold</CardTitle>
        <CardDescription>
          Not started, In progress and Completed follow the progress. A PM puts their own case on
          hold and takes it off. A new finish date is asked of the admin, who approves or rejects
          with a note.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className={aside ? "grid items-start gap-6 xl:grid-cols-2" : undefined}>
          {aside ? <div>{aside}</div> : null}
          <div className="flex flex-col gap-6">
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">On hold now</dt>
                <dd className="text-sm">
                  {onHold
                    ? openHold
                      ? `${totals?.hold_days_current ?? 0} days (since ${formatDate(openHold.started_on)})`
                      : "Since before the tool"
                    : "No"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Total days on hold</dt>
                <dd className="text-sm tabular-nums">{totals?.hold_days_total ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Holds</dt>
                <dd className="text-sm tabular-nums">{totals?.hold_count ?? 0}</dd>
              </div>
              {openHold ? (
                <div>
                  <dt className="text-xs text-muted-foreground">When it ends, it moves</dt>
                  <dd className="text-sm">{FINISH_LABELS[openHold.shift]}</dd>
                </div>
              ) : null}
            </dl>

            {waiting ? (
              <div className="flex flex-col gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="secondary">Waiting for the admin</Badge>
                  <span className="font-medium">{KIND_LABELS[waiting.kind]}</span>
                  <span>{describe(waiting)}</span>
                  <span className="text-muted-foreground">
                    — {waiting.requester?.full_name ?? "someone"},{" "}
                    {formatDateTime(waiting.requested_at)}
                  </span>
                </div>
                <p className="text-sm">{waiting.reason}</p>
                {isAdmin ? (
                  <DecideForm
                    requestId={waiting.id}
                    kind={waiting.kind}
                    askedFinish={waiting.finish}
                  />
                ) : waiting.requested_by === userId ? (
                  <div>
                    <WithdrawButton requestId={waiting.id} />
                  </div>
                ) : null}
              </div>
            ) : canAsk ? (
              <RequestForm caseId={caseId} />
            ) : null}

            {canHold && (onHold || status === "not_started" || status === "in_progress") ? (
              <HoldForm caseId={caseId} onHold={onHold} />
            ) : null}

            {isAdmin && !waiting ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">Change directly (admin)</p>
                <AdminChangeForm
                  caseId={caseId}
                  onHold={onHold}
                  canHold={status === "not_started" || status === "in_progress"}
                />
              </div>
            ) : null}
          </div>
        </div>

        <PhoneCards>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asked</TableHead>
                <TableHead>What</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Decided</TableHead>
              </TableRow>
            </TableHeader>
            <SortBody>
              {requests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-16 text-center text-muted-foreground">
                    No date changes or holds yet.
                  </TableCell>
                </TableRow>
              ) : (
                requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(r.requested_at)}
                      <div className="text-xs text-muted-foreground">
                        {r.requester?.full_name ?? "—"}
                      </div>
                    </TableCell>
                    <TableCell>
                      {KIND_LABELS[r.kind]}
                      <div className="text-xs text-muted-foreground">{describe(r)}</div>
                    </TableCell>
                    <TableCell className="max-w-72 whitespace-normal">{r.reason}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "rejected" ? "destructive" : "outline"}>
                        {REQUEST_STATUS_LABELS[r.status]}
                      </Badge>
                      {r.planned_after || r.contractual_after ? (
                        <div className="text-xs text-muted-foreground">
                          {r.planned_after
                            ? `Planned ${formatDate(r.planned_before)} → ${formatDate(r.planned_after)}`
                            : ""}
                          {r.planned_after && r.contractual_after ? "; " : ""}
                          {r.contractual_after
                            ? `Contractual ${formatDate(r.contractual_before)} → ${formatDate(r.contractual_after)}`
                            : ""}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-64 whitespace-normal">
                      {r.decided_at && r.status !== "withdrawn" && r.status !== "direct" ? (
                        <>
                          <div className="text-xs text-muted-foreground">
                            {r.decider?.full_name ?? "—"}, {formatDateTime(r.decided_at)}
                          </div>
                          {r.decision_note}
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </SortBody>
          </Table>
        </PhoneCards>
      </CardContent>
    </Card>
  );
}

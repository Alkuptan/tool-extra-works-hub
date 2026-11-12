import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { AdminFieldForm } from "@/features/cases/components/admin-field-form";
import { AssignForm } from "@/features/cases/components/assign-form";
import { CaseEditForm } from "@/features/cases/components/case-edit-form";
import { PocInput } from "@/features/cases/components/poc-input";
import { StatusBadge } from "@/features/cases/components/status-badge";
import {
  ASSIGNMENT_TYPE_LABELS,
  CATEGORY_LABELS,
  FEE_TYPE_LABELS,
  FINANCE_SYSTEM_LABELS,
  RECORD_CLASS_LABELS,
  BD_GROUP_LABELS,
  SCHEDULE_INDEX_LABELS,
  STREAM_LABELS,
  isPmLocked,
} from "@/features/cases/labels";
import {
  canAssign,
  canEditCase,
  canLowerPoc,
  canRecordPoc,
  canSeeMargin,
  isAdmin,
} from "@/features/cases/permissions";
import {
  getCase,
  getCaseMargin,
  holdsCase,
  listAgreements,
  listAssignments,
  listChanges,
  listPocHistory,
} from "@/features/cases/queries";
import { ADMIN_FIELDS, type AdminField } from "@/features/cases/schema";
import { listActivePmOptions } from "@/features/project-managers/queries";
import { CaseRequestsCard } from "@/features/requests/components/case-requests-card";
import { getHoldTotals, listCaseHolds, listCaseRequests } from "@/features/requests/queries";
import { canSeeFinance, getCaseFinance } from "@/features/finance/queries";
import { LogForm, RemoveLogEntry } from "@/features/case-log/components/log-form";
import { listUnitLog } from "@/features/case-log/queries";
import { LOG_KINDS } from "@/features/case-log/schema";
import { EmailPanel } from "@/features/client-emails/components/email-panel";
import {
  getKeyPoints,
  getSurveyLink,
  getTemplates,
  listCaseEmails,
  listEmailStatus,
  listHandoverCompanions,
} from "@/features/client-emails/queries";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireSessionPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  // RLS answers "not found" for a case this person may not see — the same
  // answer as a case that does not exist.
  const c = await getCase(id);
  if (!c || !c.id || !c.status) notFound();

  const admin = isAdmin(user);
  const [
    holds,
    agreements,
    assignments,
    pocHistory,
    margin,
    changes,
    pms,
    requests,
    holdRecords,
    holdTotals,
  ] = await Promise.all([
    holdsCase(id),
    listAgreements(id),
    listAssignments(id),
    listPocHistory(id),
    canSeeMargin(user) ? getCaseMargin(id) : Promise.resolve(null),
    admin ? listChanges(id) : Promise.resolve([]),
    canAssign(user) ? listActivePmOptions() : Promise.resolve([]),
    listCaseRequests(id),
    listCaseHolds(id),
    getHoldTotals(id),
  ]);

  // Finance figures: admins, and viewers when switched on; never PMs (RLS too).
  const finance =
    user.role !== "project_manager" && (await canSeeFinance())
      ? await getCaseFinance(c.finance_system ?? "", c.invoice_id, c.quotation_id)
      : undefined;

  const unitLog = c.unit_code ? await listUnitLog(c.unit_code) : [];
  const cairoToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    new Date(),
  );

  const isWorks = c.category === "works";

  // Client emails (0015): what is due or sent on this case, and what to build them from.
  const [emailStatus, templates, keyPointsByScope, surveyLink, sentEmails] = await Promise.all([
    isWorks ? listEmailStatus({ caseId: id }) : Promise.resolve([]),
    isWorks ? getTemplates() : Promise.resolve({} as Awaited<ReturnType<typeof getTemplates>>),
    isWorks ? getKeyPoints() : Promise.resolve({} as Record<string, string[]>),
    isWorks ? getSurveyLink() : Promise.resolve(""),
    isWorks ? listCaseEmails(id) : Promise.resolve([]),
  ]);
  const welcomeRow = emailStatus.find((e) => e.kind === "welcome");
  const handoverRow = emailStatus.find((e) => e.kind === "handover");
  const companions =
    handoverRow?.email_state === "due" && c.unit_code
      ? await listHandoverCompanions(id, c.unit_code)
      : [];
  const scopeKey = (c.scope_of_work ?? c.service ?? "").toLowerCase();
  const closed = c.record_class === "historic" || c.status === "cancelled" || c.status === "void";
  const mayRecord = isWorks && !closed && canRecordPoc(user, holds);
  const mayEdit = canEditCase(user, holds);
  const handedOverFrom = assignments.filter((a) => a.assignment_type === "previous");

  const adminValues: Partial<Record<AdminField, string | null>> = {};
  for (const key of Object.keys(ADMIN_FIELDS) as AdminField[]) {
    const value = key === "dry_cost_egp" ? margin?.dry_cost_egp : c[key as keyof typeof c];
    adminValues[key] = value === null || value === undefined ? null : String(value);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={c.case_ref ?? "Case"}
        description={`${FINANCE_SYSTEM_LABELS[c.finance_system ?? ""] ?? ""} · invoice ${c.invoice_id} · quotation ${c.quotation_id ?? "—"}`}
      >
        <StatusBadge status={c.status} />
        {c.record_class && c.record_class !== "active" ? (
          <Badge variant="outline">{RECORD_CLASS_LABELS[c.record_class]}</Badge>
        ) : null}
        {c.placeholder_invoice_number ? (
          <Badge variant="destructive">Placeholder number</Badge>
        ) : null}
        {!c.in_igouna_report ? <Badge variant="outline">Not in iGouna report</Badge> : null}
      </PageHeader>

      {handedOverFrom.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Handed over from{" "}
          {handedOverFrom.map((a) => a.project_manager?.name ?? "unknown").join(", ")}.
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Case</CardTitle>
            <CardDescription>
              {c.overridden_fields && c.overridden_fields.length > 0
                ? `Changed by an admin: ${c.overridden_fields.join(", ")}. Imports no longer replace these.`
                : "Imported from iGouna."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <Field label="Unit">{c.unit_code ?? "—"}</Field>
              <Field label="Sector / zone">{c.zone ?? c.sector ?? "—"}</Field>
              <Field label="Client">{c.client_name ?? "—"}</Field>
              <Field label="Client email">{c.client_email ?? "—"}</Field>
              <Field label="Stream">{c.stream ? STREAM_LABELS[c.stream] : "Not set"}</Field>
              <Field label="Category">
                {c.category ? CATEGORY_LABELS[c.category] : "—"}
                {c.fee_type ? ` · ${FEE_TYPE_LABELS[c.fee_type]}` : ""}
              </Field>
              <Field label="Scope of work">{c.scope_of_work ?? "—"}</Field>
              <Field label="Project manager">{c.pm_names ?? "Unassigned"}</Field>
              <div className="col-span-2">
                <Field label="Service (iGouna)">{c.service ?? "—"}</Field>
              </div>
              <Field label="Invoice date">{formatDate(c.invoice_date)}</Field>
              <Field label="Invoice paid on">{formatDate(c.invoice_paid_on)}</Field>
              <Field label="Actual start">{formatDate(c.actual_start)}</Field>
              <Field label="Actual finish">{formatDate(c.actual_finish)}</Field>
              <Field label="Contractual duration">
                {c.contractual_duration_days ? `${c.contractual_duration_days} days` : "—"}
              </Field>
              <Field label="Status in the old sheet">{c.sheet_status ?? "—"}</Field>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Money</CardTitle>
            <CardDescription>EGP. Sales and progress are measured before VAT.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <Field label="Amount before VAT">
                <span className="font-medium tabular-nums">
                  {formatEgp(c.amount_before_vat_egp)}
                </span>
                {c.value_changed_flag ? (
                  <span className="ml-2 text-xs text-destructive">changed in the last import</span>
                ) : null}
              </Field>
              <Field label="Total incl. VAT">
                <span className="tabular-nums">{formatEgp(c.total_incl_vat_egp)}</span>
              </Field>
              <Field label="Agreements (incl. tax)">
                <span className="tabular-nums">{formatEgp(c.agreement_value_egp)}</span>
              </Field>
              <Field label="Contractor">
                {c.contractor ?? "Pending agreement"}
                {c.contractor_serials ? (
                  <span className="text-xs text-muted-foreground"> · {c.contractor_serials}</span>
                ) : null}
              </Field>
              {isWorks ? (
                <>
                  <Field label="Progress">
                    <span className="font-medium tabular-nums">
                      {formatPercent(c.poc_current, 1)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      (previous {formatPercent(c.poc_previous, 1)})
                    </span>
                  </Field>
                  <Field label="Backlog">
                    <span className="tabular-nums">{formatEgp(c.backlog_egp)}</span>
                  </Field>
                </>
              ) : null}
              {canSeeMargin(user) ? (
                <>
                  <Field label="Dry cost (admin only)">
                    <span className="tabular-nums">{formatEgp(margin?.dry_cost_egp)}</span>
                    {margin?.dry_cost_source ? (
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        · {margin.dry_cost_source.replace("_", " ")}
                      </span>
                    ) : null}
                  </Field>
                  <Field label="Margin / target (admin only)">
                    <span className="tabular-nums">
                      {formatPercent(margin?.margin, 1)} / {formatPercent(margin?.target_margin, 1)}
                    </span>
                  </Field>
                </>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Schedule</CardTitle>
          <CardDescription>
            Worked out from today&apos;s date with the AD sheet&apos;s rules. Dates marked
            &ldquo;set by hand&rdquo; replace the calculated one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Field label="Contractual schedule">
              {c.contractual_index
                ? (SCHEDULE_INDEX_LABELS[c.contractual_index] ?? c.contractual_index)
                : "—"}
            </Field>
            <Field label="Project schedule">
              {c.project_index ? (SCHEDULE_INDEX_LABELS[c.project_index] ?? c.project_index) : "—"}
            </Field>
            <Field label="Delayed days">
              {c.delayed_days === null ? "—" : Math.round(c.delayed_days)}
            </Field>
            <Field label="Duration (days)">{c.schedule_duration_days ?? "—"}</Field>
            <Field label="Planned start">
              {formatDate(c.planned_start)}
              {c.planned_start_set ? (
                <span className="ml-2 text-xs text-muted-foreground">set by hand</span>
              ) : null}
            </Field>
            <Field label="Planned finish">
              {formatDate(c.planned_finish)}
              {c.planned_finish_set ? (
                <span className="ml-2 text-xs text-muted-foreground">set by hand</span>
              ) : null}
            </Field>
            <Field label="Contract finish">{formatDate(c.contract_finish)}</Field>
            <Field label="Revised finish">{formatDate(c.revised_finish)}</Field>
            <Field label="Max planned">{formatDate(c.max_planned)}</Field>
            <Field label="Max contractual">{formatDate(c.max_contractual)}</Field>
            <Field label="Target as of today">{formatPercent(c.target_today)}</Field>
            <Field label="PM target as of today">{formatPercent(c.pm_target_today)}</Field>
            <Field label="Open agreement (working days)">{c.open_agreement_days ?? "—"}</Field>
            <Field label="Project weight">{c.project_weight ?? "—"}</Field>
            <Field label="Updates and photos by">{c.updates_by ?? "—"}</Field>
          </dl>
        </CardContent>
      </Card>

      {isWorks && c.stream === "before_delivery" ? (
        <Card>
          <CardHeader>
            <CardTitle>Before Delivery status</CardTitle>
            <CardDescription>
              Where the work should be today on the way to 30 days before the unit&apos;s
              contractual delivery. Straight line; weight curves come later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Field label="Status">
                {c.bd_status ? (SCHEDULE_INDEX_LABELS[c.bd_status] ?? c.bd_status) : "—"}
              </Field>
              <Field label="Target today">{formatPercent(c.bd_target_today)}</Field>
              <Field label="Progress">{formatPercent(c.poc_current ?? 0)}</Field>
              <Field label="Group">
                {c.bd_group ? BD_GROUP_LABELS[c.bd_group] : "—"}
                {c.bd_product_group ? (
                  <span className="ml-2 text-xs text-muted-foreground">set by hand</span>
                ) : null}
              </Field>
              <Field label="Window starts">{formatDate(c.bd_window_start)}</Field>
              <Field label="Window ends">{formatDate(c.bd_window_end)}</Field>
            </dl>
            {c.bd_window_start === null ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No window: the unit has no contractual delivery date.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {finance !== undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>Finance</CardTitle>
            <CardDescription>
              {finance
                ? `Finance's file as of ${formatDate(finance.as_of)}, ${
                    c.finance_system === "GS"
                      ? "by invoice"
                      : `by quotation${finance.case_count && finance.case_count > 1 ? ` (${finance.case_count} invoices on it)` : ""}`
                  }. VAT included.`
                : "Not in the latest finance file: nothing deferred at finance."}
            </CardDescription>
          </CardHeader>
          {finance ? (
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Field label="Finance deferred">{formatEgp(finance.finance_deferred)}</Field>
                <Field label="PM deferred">{formatEgp(finance.pm_deferred)}</Field>
                <Field label="Difference (finance − PM)">{formatEgp(finance.difference)}</Field>
                <Field label="Finance POC / PM POC">
                  {formatPercent(finance.finance_poc)} / {formatPercent(finance.pm_poc)}
                </Field>
              </dl>
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      {isWorks ? (
        <Card>
          <CardHeader>
            <CardTitle>Client emails</CardTitle>
            <CardDescription>
              The welcome email when the PM is assigned; the work handover confirmation at 100%.
              Marking the handover sent completes the case.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmailPanel
              c={{
                id,
                caseRef: c.case_ref ?? "",
                unit: c.unit_code ?? "",
                clientName: c.client_name ?? "",
                clientEmail: c.client_email ?? "",
                quotation: String(c.quotation_id ?? ""),
                scope: c.scope_of_work ?? c.service ?? "",
                pmName: c.pm_names ?? "",
              }}
              today={cairoToday}
              canAct={admin || holds}
              isAdmin={admin}
              welcome={{
                state: (welcomeRow?.email_state as "due" | "sent" | undefined) ?? "none",
                days: welcomeRow?.days_waiting ?? null,
              }}
              handover={{
                state: (handoverRow?.email_state as "due" | "sent" | undefined) ?? "none",
                days: handoverRow?.days_waiting ?? null,
                reachedOn: handoverRow?.reached_on ?? null,
              }}
              templates={{
                welcome: templates.welcome,
                handover: templates.handover,
              }}
              defaultKeyPoints={keyPointsByScope[scopeKey] ?? keyPointsByScope["*"] ?? []}
              surveyLink={surveyLink}
              companions={companions.map((x) => ({
                id: x.case_id ?? "",
                caseRef: x.case_ref ?? "",
                unit: x.unit_code ?? "",
                clientName: x.client_name ?? "",
                clientEmail: x.client_email ?? "",
                quotation: String(x.quotation_id ?? ""),
                scope: x.scope ?? "",
                pmName: x.pm_names ?? "",
              }))}
              sent={sentEmails.map((e) => ({
                id: e.id,
                kind: e.kind,
                sentOn: e.sent_on,
                by: e.marker?.full_name ?? null,
                undone: e.undone_at !== null,
                completion: e.completion_date,
                dlpEnd: e.dlp_end,
                caseCount: e.case_ids.length,
              }))}
            />
          </CardContent>
        </Card>
      ) : null}

      {c.unit_code ? (
        <Card>
          <CardHeader>
            <CardTitle>Updates and feedback</CardTitle>
            <CardDescription>
              Schedule updates sent to the client, baselines, appreciations and escalations for unit{" "}
              {c.unit_code}. They feed the dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {admin || holds ? <LogForm caseId={id} today={cairoToday} /> : null}
            {unitLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead>PM</TableHead>
                    <TableHead>Note</TableHead>
                    {admin ? <TableHead className="w-24" /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unitLog.slice(0, 50).map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(e.logged_on)}</TableCell>
                      <TableCell>{LOG_KINDS[e.kind as keyof typeof LOG_KINDS] ?? e.kind}</TableCell>
                      <TableCell>{e.pm?.name ?? "—"}</TableCell>
                      <TableCell className="max-w-72 whitespace-normal">
                        {e.note ?? (e.source === "history" ? "From the planning dashboard" : "—")}
                      </TableCell>
                      {admin ? (
                        <TableCell>
                          <RemoveLogEntry id={e.id} />
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {isWorks ? (
        <CaseRequestsCard
          caseId={id}
          status={c.status}
          requests={requests}
          holds={holdRecords}
          totals={holdTotals}
          userId={user.id}
          canAsk={!admin && holds && !closed && c.status !== "completed" && c.status !== "fees"}
          isAdmin={admin}
        />
      ) : null}

      {mayRecord ? (
        <Card>
          <CardHeader>
            <CardTitle>Record progress</CardTitle>
            <CardDescription>
              Type the current total progress. The increment since the last figure is worked out for
              you.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PocInput caseId={c.id} current={c.poc_current} canLower={canLowerPoc(user)} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {mayEdit && !closed ? (
          <Card>
            <CardHeader>
              <CardTitle>Status and notes</CardTitle>
            </CardHeader>
            <CardContent>
              <CaseEditForm
                caseId={c.id}
                status={c.status}
                notes={c.notes}
                holdReason={c.hold_reason}
                actionRequired={c.action_required}
                isAdmin={admin}
              />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p>{c.notes ?? "No notes."}</p>
              {c.hold_reason ? <p>Hold reason: {c.hold_reason}</p> : null}
              {c.action_required ? <p>Action required: {c.action_required}</p> : null}
            </CardContent>
          </Card>
        )}

        {canAssign(user) ? (
          <Card>
            <CardHeader>
              <CardTitle>Assign</CardTitle>
              <CardDescription>The former PM stays on the case history.</CardDescription>
            </CardHeader>
            <CardContent>
              <AssignForm
                caseId={c.id}
                pms={pms}
                locked={isPmLocked(c.status, c.poc_current)}
                hasHolder={Boolean(c.pm_names)}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assignments</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project manager</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    Nobody has held this case.
                  </TableCell>
                </TableRow>
              ) : (
                assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{a.project_manager?.name ?? "—"}</TableCell>
                    <TableCell>
                      {ASSIGNMENT_TYPE_LABELS[a.assignment_type]}
                      {a.inferred ? (
                        <span className="text-xs text-muted-foreground"> · inferred</span>
                      ) : null}
                    </TableCell>
                    <TableCell>{formatDate(a.from_date)}</TableCell>
                    <TableCell>{formatDate(a.to_date)}</TableCell>
                    <TableCell className="max-w-96 text-xs text-muted-foreground">
                      {a.note ?? ""}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Agreements</CardTitle>
            <CardDescription>Imported from the iGouna Agreement Report.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agreement</TableHead>
                  <TableHead>Subcontractor</TableHead>
                  <TableHead>Serial</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Invoiced</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agreements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      No agreement yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  agreements.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.agreement_id}</TableCell>
                      <TableCell className="max-w-56 truncate" title={a.subcontractor ?? ""}>
                        {a.subcontractor ?? "—"}
                        {a.site_engineer ? (
                          <span className="text-muted-foreground block text-xs">
                            {a.site_engineer}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>{a.subcontract_serial ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(a.agreement_date)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(a.total === null ? null : a.total * (a.rate ?? 1))}
                      </TableCell>
                      <TableCell
                        className="text-right tabular-nums"
                        title={a.agreement_progress
                          .map(
                            (p) =>
                              `${formatDate(p.entered_at)}: ${formatPercent(Number(p.poc))}${p.invoice_no ? ` (invoice ${p.invoice_no})` : ""}`,
                          )
                          .join("\n")}
                      >
                        {a.agreement_progress[0]
                          ? formatPercent(Number(a.agreement_progress[0].poc))
                          : "—"}
                        {a.agreement_progress.length > 1 ? (
                          <span className="text-muted-foreground block text-xs">
                            {a.agreement_progress.length} entries
                          </span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {isWorks ? (
          <Card>
            <CardHeader>
              <CardTitle>Progress history</CardTitle>
              <CardDescription>Newest first. Entries are never edited.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Week of</TableHead>
                    <TableHead className="text-right">Progress</TableHead>
                    <TableHead>Entered</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pocHistory.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-muted-foreground">
                        Nothing recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pocHistory.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(p.week_start)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPercent(p.poc, 1)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {p.source === "migration"
                            ? "from the weekly sheet"
                            : `${p.entered_by_profile?.full_name ?? "—"} · ${formatDateTime(p.entered_at)}`}
                        </TableCell>
                        <TableCell className="text-xs">{p.reason ?? ""}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}
      </div>

      {admin ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Change a field (admin)</CardTitle>
              <CardDescription>
                Every change needs a note and is kept in the history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AdminFieldForm caseId={c.id} currentValues={adminValues} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Change history (admin)</CardTitle>
            </CardHeader>
            <CardContent>
              {changes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No manual changes.</p>
              ) : (
                <ul className="flex flex-col gap-3 text-sm">
                  {changes.map((change) => (
                    <li key={change.id} className="border-b pb-3 last:border-0">
                      <div>
                        <span className="font-medium">{change.field}</span>:{" "}
                        {change.old_value ?? "empty"} → {change.new_value ?? "empty"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {change.changed_by_profile?.full_name ?? "—"} ·{" "}
                        {formatDateTime(change.changed_at)}
                      </div>
                      <div className="text-xs">{change.note}</div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <p className="text-sm">
        <Link
          href={user.role === "project_manager" ? "/my-cases" : "/cases"}
          className="underline underline-offset-4"
        >
          Back to the list
        </Link>
      </p>
    </div>
  );
}

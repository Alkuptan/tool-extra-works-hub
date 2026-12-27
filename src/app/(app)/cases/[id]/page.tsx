import { SlideNav } from "@/components/slide-nav";
import { PhoneCards } from "@/components/phone-cards";
import Link from "@/components/link";
import { notFound, redirect } from "next/navigation";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate, formatDateTime, formatEgp, formatPercent, formatProgress } from "@/lib/format";
import { PmAssign } from "@/features/cases/components/pm-assign";
import { UnitCases } from "@/features/cases/components/unit-cases";
import { RememberedLink } from "@/components/list-memory";
import { LegacySwitch, LegacyTag } from "@/features/cases/components/legacy";
import { SequenceOfWorks } from "@/features/cases/components/sequence";
import { CaseClientEmail } from "@/features/cases/components/case-client-email";
import { UnitClientDialog } from "@/features/units/components/unit-client-dialog";
import { getUnitClientByCode } from "@/features/units/queries";
import { CaseEditForm } from "@/features/cases/components/case-edit-form";
import { CaseProgressFigure } from "@/features/cases/components/case-progress-figure";
import { PocInput } from "@/features/cases/components/poc-input";
import { EditableField } from "@/features/cases/components/editable-field";
import { ScheduleBadge, StatusBadge } from "@/features/cases/components/status-badge";
import {
  ASSIGNMENT_TYPE_LABELS,
  CATEGORY_LABELS,
  FEE_TYPE_LABELS,
  FINANCE_SYSTEM_LABELS,
  RECORD_CLASS_LABELS,
  BD_GROUP_LABELS,
  STREAM_LABELS,
  isPmLocked,
  OPEN_STATUSES,
} from "@/features/cases/labels";
import {
  canSetHold,
  canAssign,
  canEditCase,
  canLowerPoc,
  canRecordPoc,
  canSeeMargin,
  canSetSequence,
  isAdmin,
} from "@/features/cases/permissions";
import { getCasePage } from "@/features/cases/case-page";
import {
  getCaseMargin,
  listAgreements,
  listChanges,
  listPocHistory,
  listUnitCaseOptions,
} from "@/features/cases/queries";
import type { AdminField } from "@/features/cases/schema";
import { RevertButton } from "@/features/activity/components/revert-button";
import { fieldLabel, looksRevertable, valueLabel } from "@/features/activity/labels";
import { StatusCard } from "@/features/cases/components/status-card";
import { CaseRequestsCard } from "@/features/requests/components/case-requests-card";
import { canSeeFinance, getCaseFinance } from "@/features/finance/queries";
import { LogForm, RemoveLogEntry } from "@/features/case-log/components/log-form";
import { listUnitLog } from "@/features/case-log/queries";
import { LOG_KINDS } from "@/features/case-log/schema";
import { EmailPanel } from "@/features/client-emails/components/email-panel";
import { getMailSettings } from "@/features/newsletter-mail/queries";
import { getTemplateOverride } from "@/features/newsletter-design/queries";
import { currentMonthInCairo } from "@/features/targets/schema";
import { ccFor } from "@/features/teams/cc";
import { getCcContext } from "@/features/teams/queries";
import { unassignedLabel, zoneTeamName } from "@/features/teams/zones";
import {
  getKeyPoints,
  getSurveyLink,
  getTemplates,
  listCaseEmails,
  listEmailStatus,
  listHandoverCompanions,
  listHandoverFigures,
  listUnitNewsletterPhotos,
} from "@/features/client-emails/queries";

// "work" opens first: what changes day to day. The figures that seldom change
// (the case, its money, its agreements) wait on Details.
const TABS = [
  { key: "work", label: "Status and schedule" },
  { key: "details", label: "Details and money" },
  { key: "emails", label: "Client emails" },
  { key: "updates", label: "Updates and newsletter" },
  { key: "history", label: "History" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** A group of boxes under a small heading, inside one card. */
function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        {title}
        {hint ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>
        ) : null}
      </h3>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">{children}</div>
    </section>
  );
}

export default async function CasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireSessionPage();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const rawTab = (await searchParams).tab;
  const tabParam = Array.isArray(rawTab) ? rawTab[0] : rawTab;

  // One trip to the database for the case AND everything that needs only its
  // id (plan 042): the tab comes from the address, so what it shows is asked
  // for at the same time as the case itself, not after it.
  const admin = isAdmin(user);
  const wanted: TabKey = TABS.find((t) => t.key === tabParam)?.key ?? "work";
  const none = Promise.resolve([]);
  const onWork = wanted === "work";
  const onEmails = wanted === "emails";
  const month = currentMonthInCairo();
  const [
    // The case and everything that needs only its id, in ONE read (`case_page`,
    // plan 061): fifteen separate reads before, each a millisecond of processing.
    bundle,
    margin,
    agreements,
    [pocHistory, changes],
    // Client emails (0015): what is due or sent on this case, and what to build them from.
    [emailStatus, templates, keyPointsByScope, surveyLink, sentEmails],
    ccContext,
    mayFinance,
  ] = await Promise.all([
    // the PM list: the admin assigns to anyone, a team leader inside their team (0054)
    getCasePage(id, month, { work: onWork, pms: user.role !== "member" }),
    canSeeMargin(user) ? getCaseMargin(id) : Promise.resolve(null),
    wanted === "details" ? listAgreements(id) : none,
    Promise.all([
      wanted === "history" ? listPocHistory(id) : none,
      wanted === "history" && admin ? listChanges(id) : none,
    ]),
    Promise.all([
      onEmails ? listEmailStatus({ caseId: id }) : Promise.resolve([]),
      onEmails ? getTemplates() : Promise.resolve({} as Awaited<ReturnType<typeof getTemplates>>),
      onEmails ? getKeyPoints() : Promise.resolve({} as Record<string, string[]>),
      onEmails ? getSurveyLink() : Promise.resolve(""),
      onEmails ? listCaseEmails(id) : Promise.resolve([]),
    ]),
    onEmails ? getCcContext() : Promise.resolve(null),
    // Finance figures: admins, and viewers when switched on; never PMs (RLS too).
    wanted === "details" && user.role !== "project_manager"
      ? canSeeFinance()
      : Promise.resolve(false),
  ]);
  const {
    c,
    // where the figures came from (plan 054): passed on to the reads below
    source,
    holds,
    assignments,
    pms: allPms,
    scope,
    zoneTeams,
    requests,
    holdRecords,
    holdTotals,
    // Sequence of works: the case this one follows, the ones following it.
    caseLink,
    followers,
    // the unit's other cases, to step to from here
    unitCases,
    // The month's PM target for this case (the increment asked for, and its value).
    monthTarget: monthTargetRead,
  } = bundle;
  // RLS answers "not found" for a case this person may not see — the same
  // answer as a case that does not exist.
  if (!c || !c.id || !c.status) notFound();

  const isWorks = c.category === "works";
  const assigns = canAssign(user, scope.leads);
  const pms = admin ? allPms : assigns ? allPms.filter((pm) => scope.pmIds.includes(pm.id)) : [];
  // a running case nobody holds belongs to its zone's team
  const nobody = unassignedLabel(
    !c.pm_names && isWorks && OPEN_STATUSES.includes(c.status)
      ? zoneTeamName(zoneTeams, c.zone, c.sector)
      : null,
  );
  // Fees have no client emails; a case without a unit has no log.
  const tabs = TABS.filter(
    (t) => (t.key !== "emails" || isWorks) && (t.key !== "updates" || Boolean(c.unit_code)),
  );
  const tab: TabKey = tabs.find((t) => t.key === wanted)?.key ?? "work";
  // A tab this case does not have (emails on a fees case): open the case's first tab.
  if (tab !== wanted) redirect(`/cases/${id}`);
  const monthTarget = isWorks ? monthTargetRead : null;

  // The few reads that need something from the case itself (its unit, its
  // invoice): one more trip, and only when the tab or the role asks for them.
  const [sequenceOptions, finance, unitLog, unitClient] = await Promise.all([
    onWork && isWorks && canSetSequence(user) && c.unit_code
      ? listUnitCaseOptions(c.unit_code, id, source)
      : none,
    mayFinance
      ? getCaseFinance(c.finance_system ?? "", c.invoice_id, c.quotation_id)
      : Promise.resolve(undefined),
    tab === "updates" && c.unit_code ? listUnitLog(c.unit_code) : none,
    // The admin adds the client's email from here: it is kept on the unit.
    admin ? getUnitClientByCode(c.unit_code) : Promise.resolve(null),
  ]);
  const revertedIds = new Set(
    changes.map((change) => change.reverts).filter((r): r is string => Boolean(r)),
  );
  const cairoToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    new Date(),
  );
  // The PM is copied too when someone else (the admin) prepares the email.
  const copies = ccContext ? ccFor(c.pm_names, ccContext, user.email).cc : [];
  const welcomeRow = emailStatus.find((e) => e.kind === "welcome");
  const handoverRow = emailStatus.find((e) => e.kind === "handover");
  // Only while a handover email is due: the cases to combine, and the
  // newsletter's photo design for the handover page (plan 064).
  const handoverDue = handoverRow?.email_state === "due";
  const [companions, pageDesign, newsletterPhotos, pageWidthPx] = await Promise.all([
    handoverDue && c.unit_code ? listHandoverCompanions(id, c.unit_code) : [],
    handoverDue ? getTemplateOverride("photos") : null,
    handoverDue && c.unit_code ? listUnitNewsletterPhotos(c.unit_code) : [],
    // the handover page is drawn in the email as wide as the newsletter is
    handoverDue ? getMailSettings().then((m) => m.imageWidthPx) : undefined,
  ]);
  const companionFigures = await listHandoverFigures(
    companions.map((x) => x.case_id ?? "").filter(Boolean),
  );
  const scopeKey = (c.scope_of_work ?? c.service ?? "").toLowerCase();
  const closed = c.record_class === "historic" || c.status === "cancelled" || c.status === "void";
  const legacy = c.is_legacy === true;
  // A finished case has nothing left to record; an admin can still correct it.
  const finished = c.status === "completed" && (c.poc_current ?? 0) >= 1;
  const mayRecord =
    isWorks && !closed && canRecordPoc(user, holds, legacy) && (!finished || canLowerPoc(user));
  const mayEdit = canEditCase(user, holds, legacy);
  const handedOverFrom = assignments.filter((a) => a.assignment_type === "previous");

  /** A box an admin can click to change its field; the stored value starts the dialog. */
  const stored = (field: AdminField): string | null => {
    const value = field === "dry_cost_egp" ? margin?.dry_cost_egp : c[field as keyof typeof c];
    return value === null || value === undefined ? null : String(value);
  };
  const edit = (field: AdminField) => ({ caseId: id, field, value: stored(field), canEdit: admin });
  const read = { caseId: id };
  const days = (value: number | null) => (value ? `${value} days` : "—");
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(
    new Date(`${month}T00:00:00Z`),
  );
  // Where the schedule says the work should be today: the contractual target
  // (After Delivery) or the Before Delivery target. Shown beside the progress
  // while the case is running.
  const running = c.status === "in_progress" || c.status === "not_started";
  const target =
    isWorks && running
      ? c.stream === "before_delivery"
        ? c.bd_target_today
        : c.target_today
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={c.case_ref ?? "Case"}
        description={`${FINANCE_SYSTEM_LABELS[c.finance_system ?? ""] ?? ""} · invoice ${c.invoice_id} · quotation ${c.quotation_id ?? "—"}`}
      >
        <StatusBadge status={c.status} schedule={c.schedule_status} />
        {admin && unitClient ? (
          <UnitClientDialog
            unitId={unitClient.id}
            unitCode={unitClient.unitCode}
            clientName={unitClient.clientName ?? c.client_name}
            clientEmails={unitClient.clientEmails ?? c.client_email}
          />
        ) : admin ? (
          <CaseClientEmail caseId={id} email={c.client_email} />
        ) : null}
        {legacy ? <LegacyTag /> : null}
        {admin ? <LegacySwitch caseId={id} legacy={legacy} /> : null}
        {c.record_class && c.record_class !== "active" ? (
          <Badge variant="outline">{RECORD_CLASS_LABELS[c.record_class]}</Badge>
        ) : null}
        {c.placeholder_invoice_number ? (
          <Badge variant="destructive">Placeholder number</Badge>
        ) : null}
        {!c.in_igouna_report ? <Badge variant="outline">Not in iGouna report</Badge> : null}
      </PageHeader>

      <p className="text-sm">
        <RememberedLink name="cases" href="/cases" className="underline underline-offset-4">
          ← Back to the list, as you left it
        </RememberedLink>
      </p>
      {c.unit_code ? (
        <UnitCases
          unitCode={c.unit_code}
          cases={unitCases}
          currentId={id}
          tab={tab === "work" ? "" : tab}
        />
      ) : null}

      {/* At a glance: the same figures as the columns of All cases, in the same order. */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
        <EditableField big label="Unit" {...edit("unit_code")}>
          {c.unit_code ?? "—"}
        </EditableField>
        <EditableField big label="Stream" {...edit("stream")}>
          {c.stream ? STREAM_LABELS[c.stream] : "Not set"}
        </EditableField>
        <EditableField big label="Quotation" {...edit("quotation_id")}>
          {c.quotation_id ?? "—"}
        </EditableField>
        <EditableField big label="Invoice paid on" {...edit("invoice_paid_on")}>
          {formatDate(c.invoice_paid_on)}
        </EditableField>
        <EditableField big label="Invoice amount" {...edit("amount_before_vat_egp")}>
          <span className="tabular-nums">{formatEgp(c.amount_before_vat_egp)}</span>
          {c.value_changed_flag ? (
            <span className="block text-xs font-normal text-destructive">
              changed in the last import
            </span>
          ) : null}
        </EditableField>
        <EditableField big label="Scope" {...edit("scope_of_work")}>
          {c.scope_of_work ?? c.service ?? "—"}
        </EditableField>
        {/* Hold on / off from the card: the PM on their own case, the admin
            on any; the admin also cancels, voids or reopens (0051). */}
        <StatusCard
          caseId={id}
          status={c.status}
          hold={
            !isWorks || closed || legacy
              ? null
              : admin
                ? "admin"
                : canSetHold(user, holds, legacy)
                  ? "pm"
                  : null
          }
          canClose={admin && c.record_class !== "historic"}
        >
          <StatusBadge status={c.status} schedule={c.schedule_status} />
        </StatusCard>
        {assigns ? (
          <PmAssign
            variant="card"
            nobody={nobody}
            caseId={id}
            label={c.unit_code ?? c.case_ref ?? "this case"}
            pmNames={c.pm_names}
            pms={pms}
            locked={isPmLocked(c.status, c.poc_current)}
          >
            {handedOverFrom.length > 0 ? (
              <span className="block text-xs text-muted-foreground">
                from {handedOverFrom.map((a) => a.project_manager?.name ?? "unknown").join(", ")}
              </span>
            ) : null}
          </PmAssign>
        ) : (
          <EditableField big label="PM" {...read}>
            {c.pm_names ?? nobody}
            {handedOverFrom.length > 0 ? (
              <span className="block text-xs font-normal text-muted-foreground">
                from {handedOverFrom.map((a) => a.project_manager?.name ?? "unknown").join(", ")}
              </span>
            ) : null}
          </EditableField>
        )}
        <EditableField big label="Contractor" {...read}>
          {c.contractor ?? "Pending agreement"}
        </EditableField>
        <EditableField big label="Progress" {...read}>
          {isWorks ? (
            <CaseProgressFigure
              caseId={c.id}
              current={c.poc_current}
              previous={c.poc_previous}
              target={target}
            />
          ) : (
            "—"
          )}
        </EditableField>
        {isWorks ? (
          <EditableField big label={`Target this month (${monthLabel})`} {...read}>
            {monthTarget && monthTarget.pct !== null ? (
              <>
                <span className="tabular-nums">+{formatPercent(monthTarget.pct, 1)}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  EGP {formatEgp(monthTarget.egp)}
                  {monthTarget.issued ? "" : " · not issued yet"}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </EditableField>
        ) : null}
        <EditableField big label="Max contractual" {...read}>
          {formatDate(c.max_contractual)}
        </EditableField>
        {/* the day the works were finished: asked for on top, not only under Details (plan 094) */}
        <EditableField big label="Actual finish" {...edit("actual_finish")}>
          {formatDate(c.actual_finish)}
        </EditableField>
        <EditableField
          big
          label="Durations (contractual / planned)"
          {...edit("contractual_duration_days")}
        >
          {days(c.contractual_duration_days)} / {days(c.duration_days)}
        </EditableField>
      </div>

      {mayRecord ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-medium">Record progress</h2>
            <p className="text-xs text-muted-foreground">
              Type the current total progress; the increment is worked out for you. At 100% the case
              becomes Completed, finished today.
            </p>
          </div>
          <div className="ml-auto">
            <PocInput caseId={c.id} current={c.poc_current} />
          </div>
        </div>
      ) : null}

      <SlideNav
        current={tab}
        className="relative flex flex-wrap gap-2 border-b pb-2"
        aria-label="Case sections"
      >
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.key === "work" ? `/cases/${id}` : `/cases/${id}?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            scroll={false}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm",
              tab === t.key ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
            )}
          >
            {t.label}
          </Link>
        ))}
      </SlideNav>

      {tab === "work" ? (
        <>
          {/* One box: the notes beside the hold and the finish-date requests.
              A case never held has no totals row: the box shows all the same,
              or nobody could ask for a date or put a first hold on it. */}
          {isWorks ? (
            <CaseRequestsCard
              caseId={id}
              status={c.status}
              requests={requests}
              holds={holdRecords}
              totals={holdTotals}
              userId={user.id}
              canAsk={
                !admin &&
                holds &&
                !legacy &&
                !closed &&
                c.status !== "completed" &&
                c.status !== "fees"
              }
              canHold={canSetHold(user, holds, legacy) && !closed}
              isAdmin={admin}
              aside={
                mayEdit && !closed ? (
                  <CaseEditForm
                    caseId={c.id}
                    status={c.status}
                    notes={c.notes}
                    holdReason={c.hold_reason}
                    actionRequired={c.action_required}
                  />
                ) : (
                  <div className="flex flex-col gap-3 text-sm">
                    <p>{c.notes ?? "No notes."}</p>
                    {c.hold_reason ? <p>Hold reason: {c.hold_reason}</p> : null}
                    {c.action_required ? <p>Action required: {c.action_required}</p> : null}
                  </div>
                )
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent>
                {mayEdit && !closed ? (
                  <CaseEditForm
                    caseId={c.id}
                    status={c.status}
                    notes={c.notes}
                    holdReason={c.hold_reason}
                    actionRequired={c.action_required}
                  />
                ) : (
                  <div className="flex flex-col gap-3 text-sm">
                    <p>{c.notes ?? "No notes."}</p>
                    {c.hold_reason ? <p>Hold reason: {c.hold_reason}</p> : null}
                    {c.action_required ? <p>Action required: {c.action_required}</p> : null}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Schedule</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <Section
                title="Schedule"
                hint="Worked out from today's date; a date set by hand replaces the calculated one."
              >
                <div className="col-span-full">
                  <SequenceOfWorks
                    caseId={id}
                    link={caseLink}
                    followers={followers}
                    options={sequenceOptions}
                    canSet={canSetSequence(user)}
                    handSet={{ start: c.planned_start_set, finish: c.planned_finish_set }}
                  />
                </div>
                <EditableField label="Contractual schedule" {...read}>
                  <ScheduleBadge schedule={c.contractual_index} />
                </EditableField>
                <EditableField label="Project schedule" {...read}>
                  <ScheduleBadge schedule={c.project_index} />
                </EditableField>
                <EditableField label="Delayed days" {...read}>
                  {c.delayed_days === null ? "—" : Math.round(c.delayed_days)}
                </EditableField>
                <EditableField label="Contractual duration" {...edit("contractual_duration_days")}>
                  {days(c.contractual_duration_days)}
                </EditableField>
                <EditableField label="Planned duration" {...edit("duration_days")}>
                  {days(c.duration_days)}
                </EditableField>
                <EditableField label="Duration used" {...read}>
                  {days(c.schedule_duration_days)}
                </EditableField>
                <EditableField label="Planned start" {...edit("planned_start_set")}>
                  {formatDate(c.planned_start)}
                  {c.planned_start_set ? (
                    <span className="block text-xs text-muted-foreground">set by hand</span>
                  ) : caseLink ? (
                    <span className="block text-xs text-muted-foreground">
                      follows {caseLink.predecessorRef}
                    </span>
                  ) : null}
                </EditableField>
                <EditableField label="Planned finish" {...edit("planned_finish_set")}>
                  {formatDate(c.planned_finish)}
                  {c.planned_finish_set ? (
                    <span className="block text-xs text-muted-foreground">set by hand</span>
                  ) : caseLink ? (
                    <span className="block text-xs text-muted-foreground">
                      follows {caseLink.predecessorRef}
                    </span>
                  ) : null}
                </EditableField>
                <EditableField label="Contract finish" {...edit("contract_finish_set")}>
                  {formatDate(c.contract_finish)}
                  {c.contract_finish_set ? (
                    <span className="block text-xs text-muted-foreground">set by hand</span>
                  ) : null}
                </EditableField>
                <EditableField label="Revised finish" {...read}>
                  {formatDate(c.revised_finish)}
                </EditableField>
                <EditableField label="Max planned" {...read}>
                  {formatDate(c.max_planned)}
                </EditableField>
                <EditableField label="Target as of today" {...read}>
                  {formatPercent(c.target_today)}
                </EditableField>
                <EditableField label="PM target as of today" {...read}>
                  {formatPercent(c.pm_target_today)}
                </EditableField>
                <EditableField label="Open agreement (working days)" {...read}>
                  {c.open_agreement_days ?? "—"}
                </EditableField>
                <EditableField label="Project weight" {...read}>
                  {c.project_weight ?? "—"}
                </EditableField>
                <EditableField label="Updates and photos by" {...read}>
                  {c.updates_by ?? "—"}
                </EditableField>
              </Section>

              {isWorks && c.stream === "before_delivery" ? (
                <Section
                  title="Before Delivery status"
                  hint={
                    c.bd_window_start === null
                      ? "No window: the unit has no contractual delivery date."
                      : "Where the work should be on the way to 30 days before contractual delivery."
                  }
                >
                  <EditableField label="Status" {...read}>
                    <ScheduleBadge schedule={c.bd_status} />
                  </EditableField>
                  <EditableField label="Target today" {...read}>
                    {formatPercent(c.bd_target_today)}
                  </EditableField>
                  <EditableField label="Group" {...edit("bd_product_group")}>
                    {c.bd_group ? BD_GROUP_LABELS[c.bd_group] : "—"}
                    {c.bd_product_group ? (
                      <span className="block text-xs text-muted-foreground">set by hand</span>
                    ) : null}
                  </EditableField>
                  <EditableField label="Window starts" {...read}>
                    {formatDate(c.bd_window_start)}
                  </EditableField>
                  <EditableField label="Window ends" {...read}>
                    {formatDate(c.bd_window_end)}
                  </EditableField>
                </Section>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === "details" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Details and money</CardTitle>
              <CardDescription>
                {admin ? "Click a box with a pencil to change it; every change needs a note. " : ""}
                {c.overridden_fields && c.overridden_fields.length > 0
                  ? `Changed by an admin: ${c.overridden_fields.join(", ")}. Imports no longer replace these.`
                  : c.in_igouna_report
                    ? "Imported from iGouna."
                    : "Added by hand."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <Section title="Case">
                <EditableField label="Client" {...edit("client_name")}>
                  {c.client_name ?? "—"}
                </EditableField>
                <EditableField label="Client email" {...edit("client_email")}>
                  {c.client_email ?? "—"}
                </EditableField>
                <EditableField label="Zone" {...edit("zone")}>
                  {c.zone ?? c.sector ?? "—"}
                </EditableField>
                <EditableField label="Category" {...edit("category")}>
                  {c.category ? CATEGORY_LABELS[c.category] : "—"}
                </EditableField>
                {c.category === "fees" ? (
                  <EditableField label="Fee type" {...edit("fee_type")}>
                    {c.fee_type ? FEE_TYPE_LABELS[c.fee_type] : "—"}
                  </EditableField>
                ) : null}
                <EditableField label="Record class" {...edit("record_class")}>
                  {c.record_class ? RECORD_CLASS_LABELS[c.record_class] : "—"}
                </EditableField>
                <EditableField label="Invoice date" {...edit("invoice_date")}>
                  {formatDate(c.invoice_date)}
                </EditableField>
                <EditableField label="Actual start" {...edit("actual_start")}>
                  {formatDate(c.actual_start)}
                </EditableField>
                <EditableField label="Actual finish" {...edit("actual_finish")}>
                  {formatDate(c.actual_finish)}
                </EditableField>
                <EditableField label="Service (iGouna)" {...read} className="col-span-2">
                  {c.service ?? "—"}
                </EditableField>
                {c.sheet_status ? (
                  <EditableField label="Status in the old sheet" {...read}>
                    {c.sheet_status}
                  </EditableField>
                ) : null}
              </Section>

              <Section title="Money" hint="EGP. Sales and progress are measured before VAT.">
                <EditableField label="Total incl. VAT" {...edit("total_incl_vat_egp")}>
                  <span className="tabular-nums">{formatEgp(c.total_incl_vat_egp)}</span>
                </EditableField>
                <EditableField label="Agreements (incl. tax)" {...read}>
                  <span className="tabular-nums">{formatEgp(c.agreement_value_egp)}</span>
                  {c.contractor_serials ? (
                    <span className="block text-xs text-muted-foreground">
                      {c.contractor_serials}
                    </span>
                  ) : null}
                </EditableField>
                <EditableField label="Agreement before tax" {...edit("agreement_subtotal_egp")}>
                  <span className="tabular-nums">{formatEgp(c.agreement_subtotal_egp)}</span>
                </EditableField>
                {isWorks ? (
                  <EditableField label="Backlog" {...read}>
                    <span className="tabular-nums">{formatEgp(c.backlog_egp)}</span>
                  </EditableField>
                ) : null}
                {canSeeMargin(user) ? (
                  <>
                    <EditableField label="Dry cost (admin only)" {...edit("dry_cost_egp")}>
                      <span className="tabular-nums">{formatEgp(margin?.dry_cost_egp)}</span>
                      {margin?.dry_cost_source ? (
                        <span className="block text-xs text-muted-foreground">
                          {margin.dry_cost_source.replace("_", " ")}
                        </span>
                      ) : null}
                    </EditableField>
                    <EditableField label="Margin / target (admin only)" {...read}>
                      <span className="tabular-nums">
                        {formatPercent(margin?.margin, 1)} /{" "}
                        {formatPercent(margin?.target_margin, 1)}
                      </span>
                    </EditableField>
                  </>
                ) : null}
              </Section>

              {finance !== undefined ? (
                <Section
                  title="Finance"
                  hint={
                    finance
                      ? `Finance's file as of ${formatDate(finance.as_of)}, ${
                          c.finance_system === "GS"
                            ? "by invoice"
                            : `by quotation${finance.case_count && finance.case_count > 1 ? ` (${finance.case_count} invoices on it)` : ""}`
                        }. VAT included.`
                      : "Not in the latest finance file: nothing deferred at finance."
                  }
                >
                  {finance ? (
                    <>
                      <EditableField label="Finance deferred" {...read}>
                        {formatEgp(finance.finance_deferred)}
                      </EditableField>
                      <EditableField label="PM deferred" {...read}>
                        {formatEgp(finance.pm_deferred)}
                      </EditableField>
                      <EditableField label="Difference (finance − PM)" {...read}>
                        {formatEgp(finance.difference)}
                      </EditableField>
                      <EditableField label="Finance POC / PM POC" {...read}>
                        {formatPercent(finance.finance_poc)} / {formatPercent(finance.pm_poc)}
                      </EditableField>
                    </>
                  ) : null}
                </Section>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Agreements</CardTitle>
              <CardDescription>Imported from the iGouna Agreement Report.</CardDescription>
            </CardHeader>
            <CardContent>
              <PhoneCards>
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
                  <SortBody>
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
                  </SortBody>
                </Table>
              </PhoneCards>
            </CardContent>
          </Card>
        </>
      ) : null}

      {tab === "emails" ? (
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
                amountEgp: Number(c.total_incl_vat_egp ?? 0),
                start: c.actual_start ?? c.planned_start ?? null,
              }}
              pageDesign={pageDesign}
              pageWidthPx={pageWidthPx}
              newsletterPhotos={newsletterPhotos}
              today={cairoToday}
              canAct={admin || (holds && !legacy)}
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
              // who is copied is one rule for every email: team leader + the main list
              templates={{
                welcome: { ...templates.welcome, cc: copies.join("; ") },
                handover: { ...templates.handover, cc: copies.join("; ") },
              }}
              defaultKeyPoints={keyPointsByScope[scopeKey] ?? keyPointsByScope["*"] ?? []}
              surveyLink={surveyLink}
              // the unit's other running quotations: they can follow in the same email at 100%
              notYet={
                handoverDue
                  ? unitCases
                      .filter(
                        (x) =>
                          x.id !== id &&
                          x.poc !== null &&
                          Number(x.poc) < 1 &&
                          ["not_started", "in_progress", "hold"].includes(x.status ?? ""),
                      )
                      .map((x) => ({
                        id: x.id,
                        label: [x.caseRef, x.quotationId ? `Q ${x.quotationId}` : null, x.scope]
                          .filter(Boolean)
                          .join(" · "),
                        progress: formatProgress(x.poc),
                      }))
                  : []
              }
              companions={companions.map((x) => ({
                id: x.case_id ?? "",
                caseRef: x.case_ref ?? "",
                unit: x.unit_code ?? "",
                clientName: x.client_name ?? "",
                clientEmail: x.client_email ?? "",
                quotation: String(x.quotation_id ?? ""),
                scope: x.scope ?? "",
                pmName: x.pm_names ?? "",
                amountEgp: companionFigures[x.case_id ?? ""]?.amountEgp ?? 0,
                start: companionFigures[x.case_id ?? ""]?.start ?? null,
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

      {tab === "updates" ? (
        <Card>
          <CardHeader>
            <CardTitle>Updates and newsletter</CardTitle>
            <CardDescription>
              Updates sent to the client, baselines, appreciations and escalations for unit{" "}
              {c.unit_code}. A newsletter marked sent on the Newsletters screen is added here by
              itself. They feed the dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {admin || (holds && !legacy) ? <LogForm caseId={id} today={cairoToday} /> : null}
            {unitLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
            ) : (
              <PhoneCards>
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
                  <SortBody>
                    {unitLog.slice(0, 50).map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(e.logged_on)}
                        </TableCell>
                        <TableCell>
                          {LOG_KINDS[e.kind as keyof typeof LOG_KINDS] ?? e.kind}
                        </TableCell>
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
                  </SortBody>
                </Table>
              </PhoneCards>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "history" ? (
        <>
          {isWorks ? (
            <Card>
              <CardHeader>
                <CardTitle>Progress history</CardTitle>
                <CardDescription>Newest first. Entries are never edited.</CardDescription>
              </CardHeader>
              <CardContent>
                <PhoneCards>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Week of</TableHead>
                        <TableHead className="text-right">Progress</TableHead>
                        <TableHead>Entered</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <SortBody>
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
                    </SortBody>
                  </Table>
                </PhoneCards>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Assignments</CardTitle>
            </CardHeader>
            <CardContent>
              <PhoneCards>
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
                  <SortBody>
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
                  </SortBody>
                </Table>
              </PhoneCards>
            </CardContent>
          </Card>

          {admin ? (
            <Card>
              <CardHeader>
                <CardTitle>Changes (admin)</CardTitle>
                <CardDescription>
                  Every field changed by hand, with who, when and why. Revert puts one change back,
                  if nothing changed it since.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {changes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No manual changes.</p>
                ) : (
                  <ul className="flex flex-col gap-3 text-sm">
                    {changes.map((change) => (
                      <li
                        key={change.id}
                        className="flex items-start justify-between gap-3 border-b pb-3 last:border-0"
                      >
                        <div className="min-w-0">
                          <div className="break-words">
                            <span className="font-medium">{fieldLabel(change.field)}</span>:{" "}
                            {valueLabel(change.field, change.old_value)} →{" "}
                            {valueLabel(change.field, change.new_value)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {change.changed_by_profile?.full_name ?? "—"} ·{" "}
                            {formatDateTime(change.changed_at)}
                          </div>
                          <div className="text-xs break-words">{change.note}</div>
                        </div>
                        {revertedIds.has(change.id) ? (
                          <span className="shrink-0 text-xs text-muted-foreground">Reverted</span>
                        ) : looksRevertable(change, revertedIds) ? (
                          <RevertButton
                            changeId={change.id}
                            what={`${fieldLabel(change.field)} of this case`}
                            from={valueLabel(change.field, change.new_value)}
                            to={valueLabel(change.field, change.old_value)}
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      <p className="text-sm">
        <RememberedLink name="cases" href="/cases" className="underline underline-offset-4">
          Back to the list
        </RememberedLink>
      </p>
    </div>
  );
}

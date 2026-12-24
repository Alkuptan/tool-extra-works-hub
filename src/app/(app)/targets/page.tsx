import { pickAllows, readPick } from "@/lib/picks";
import { requireRolePage } from "@/lib/supabase/dal";
import { myPmScope } from "@/features/teams/queries";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Enlarge } from "@/components/enlarge";
import { cn } from "@/lib/utils";
import { formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { STREAM_LABELS } from "@/features/cases/labels";
import { canSeeFinance } from "@/features/finance/queries";
import { MonthActions } from "@/features/targets/components/month-actions";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { RequirementForm } from "@/features/targets/components/requirement-form";
import { TargetFilters } from "@/features/targets/components/target-filters";
import { TargetsTable } from "@/features/targets/components/targets-table";
import { targetRow } from "@/features/targets/rows";
import { listActivePmOptions } from "@/features/project-managers/queries";
import { caseSource } from "@/features/cases/queries";
import { TargetsExport } from "@/features/targets/components/targets-export";
import {
  contractorSideByCase,
  contractorTargetFigures,
  pmTargetFigures,
  hasPm,
  splitNames,
  totalFigures,
} from "@/features/targets/progress";
import { listContractorTargets } from "@/features/contractor-targets/queries";
import {
  getActuals,
  getRequirements,
  getTargetMonth,
  listExtraProgress,
  listQuotationsOfCases,
  listTargetQuotations,
  listMonthTargets,
} from "@/features/targets/queries";
import { currentMonthInCairo, monthFromParam } from "@/features/targets/schema";

type SearchParams = Record<string, string | string[] | undefined>;

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const STREAMS = ["after_delivery", "before_delivery"] as const;

export default async function TargetsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireRolePage("admin", "member", "project_manager");
  const raw = await searchParams;
  const month = monthFromParam(
    Array.isArray(raw.month) ? raw.month[0] : raw.month,
    currentMonthInCairo(),
  );
  const admin = user.role === "admin";

  const finance = await canSeeFinance();
  const pmView = user.role === "project_manager";
  // A team leader reads the team's targets too (0044): they get the PM filter.
  const leads = pmView && (await myPmScope()).leads;
  // asked once for the page: the saved case figures, or the calculation (plan 054)
  const source = caseSource();
  const stateRead = getTargetMonth(month);
  const [
    state,
    targets,
    { extras, extraQuotations },
    contractorRows,
    requirements,
    actuals,
    pmChoices,
    targetQuotations,
  ] = await Promise.all([
    stateRead,
    // RLS: a PM gets the targets of their own cases, once the month is issued
    listMonthTargets(month, source),
    // progress gained on cases with no target in the month (added mid-month)
    listExtraProgress(month, source).then(async (extras) => ({
      extras,
      extraQuotations: await listQuotationsOfCases(
        extras.flatMap((e) => (e.case_id ? [e.case_id] : [])),
      ),
    })),
    listContractorTargets(month),
    finance ? getRequirements(month) : Promise.resolve({} as Record<string, number>),
    finance ? getActuals(month) : Promise.resolve(null),
    admin ? listActivePmOptions() : Promise.resolve([]),
    listTargetQuotations(month, stateRead),
  ]);
  // A case is named by its quotation here (GS-quotation); with no quotation, by its invoice.
  const refOf = (t: { case_id: string | null; case_ref: string | null }) => {
    const quotation = targetQuotations.get(t.case_id ?? "") ?? extraQuotations.get(t.case_id ?? "");
    const system = (t.case_ref ?? "").split("-")[0];
    return quotation && system ? `${system}-${quotation}` : (t.case_ref ?? "");
  };
  const issued = state?.status === "issued";
  const generated = targets.length > 0;
  const overrides = targets.filter((t) => t.override_pct !== null).length;
  // An issued month is corrected until it ends; after that it is history.
  const locked = issued && month < currentMonthInCairo();
  const extraIds = new Set(extras.map((e) => e.case_id));
  // A project manager's (or team leader's) targets are the cases that have a
  // PM: an open case nobody holds in the team's zones is theirs to read and
  // pick up, but its progress is nobody's achievement (plan 091).
  const everyRow = [...targets, ...extras].filter((t) => !pmView || hasPm(t));

  // The filters are on top: the cards and the table both follow them.
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  // tick lists (plan 090): several PMs / contractors, or all but some
  const pm = readPick(first(raw.pm));
  const contractor = readPick(first(raw.contractor));
  const streamParam = first(raw.stream) ?? "";
  const stream = STREAMS.find((value) => value === streamParam) ?? "";
  const pmOptions = [...new Set(everyRow.flatMap((t) => splitNames(t.pm_names)))].sort();
  const contractorOptions = [
    ...new Set(everyRow.map((t) => t.contractor).filter((c): c is string => Boolean(c))),
  ].sort();
  const filtered = Boolean(pm || contractor);
  const shown = everyRow
    .filter((t) => !stream || t.stream === stream)
    .filter((t) => pickAllows(pm, splitNames(t.pm_names)))
    .filter((t) => pickAllows(contractor, t.contractor ? [t.contractor] : []))
    .map((t) => ({ t, figures: pmTargetFigures(t), value: Number(t.amount_before_vat_egp ?? 0) }));
  const sums = totalFigures(shown);
  // The contractors' targets on the same cases, beside the PM's.
  const contractorSide = contractorSideByCase(contractorRows);
  const shownCases = new Set(shown.map(({ t }) => t.case_id));
  const contractorSums = totalFigures(
    contractorRows
      .filter((r) => r.case_id && shownCases.has(r.case_id))
      .map((r) => ({ figures: contractorTargetFigures(r), value: Number(r.value_egp ?? 0) })),
  );
  // Every line as plain values: the list draws the first ones and the rest on
  // scroll, and the download reads the same lines (plan 055).
  const rows = shown.map(({ t, figures, value }) =>
    targetRow(t, {
      month,
      caseRef: refOf(t),
      // a case with no stream is still listed and counted in the list's totals (plan 067)
      streamLabel: t.stream ? STREAM_LABELS[t.stream] : "Stream not set",
      figures,
      value,
      side: contractorSide.get(t.case_id ?? ""),
      extra: extraIds.has(t.case_id),
      actual: actuals?.available ? (actuals.byCase.get(t.case_id ?? "") ?? null) : null,
    }),
  );
  // Progress on cases with no stream: in the list and its totals, in neither box.
  const noStream = shown.filter(({ t }) => !t.stream);
  const noStreamEgp = noStream.reduce((sum, { figures }) => sum + figures.achievedEgp, 0);
  const tone = (value: number | null) =>
    value === null || Math.abs(value) < 0.0005
      ? undefined
      : value < 0
        ? "text-destructive"
        : "text-emerald-700";

  // One card per stream in view. The review figures (target, achieved) follow
  // the filters; how the target was made up is a whole-month figure.
  const totals = STREAMS.filter((value) => !stream || value === stream).map((stream) => {
    const inView = shown.filter(({ t }) => t.stream === stream);
    const review = totalFigures(inView);
    const rows = targets.filter((t) => t.stream === stream);
    const egp = (pick: (t: (typeof rows)[number]) => number) =>
      rows.reduce((sum, t) => sum + pick(t) * Number(t.amount_before_vat_egp ?? 0), 0);
    const requirement = requirements[stream];
    return {
      stream,
      cases: inView.filter(({ t }) => Number(t.final_pct ?? 0) > 0).length,
      extra: inView.filter(({ t }) => extraIds.has(t.case_id)).length,
      review,
      deadline: egp((t) => Number(t.deadline_pct ?? 0)),
      raised: egp((t) => Number(t.raised_pct ?? 0)),
      requirement,
      // what is still to achieve for the requirement, counting every case with
      // progress this month, with a target or not (plan 068)
      gap: requirement !== undefined ? Math.max(0, requirement - review.achievedEgp) : undefined,
      actual: actuals?.available ? (actuals.byStream[stream] ?? 0) : undefined,
    };
  });

  // The two streams together, when both are in view: what the list's totals
  // row adds up (a case with no stream included). The gap is each stream's own
  // gap added: a stream over its requirement does not cover the other's.
  const bothRequired = totals.every((t) => t.requirement !== undefined);
  const overall = stream
    ? null
    : {
        cases: shown.filter(({ t }) => Number(t.final_pct ?? 0) > 0).length,
        extra: shown.filter(({ t }) => extraIds.has(t.case_id)).length,
        requirement: bothRequired
          ? totals.reduce((sum, t) => sum + (t.requirement ?? 0), 0)
          : undefined,
        gap: totals.reduce((sum, t) => sum + (t.gap ?? 0), 0),
      };

  return (
    <div className="space-y-3 pb-6">
      <PageHeader
        title={pmView ? (leads ? "My team's targets" : "My targets") : "Targets"}
        description={
          pmView
            ? "Your cases' targets for the month against what was achieved, with the contractor's target on the same case. Progress on a case with no target counts too. EGP before VAT."
            : "Each case's progress to add this month, worked out from the progress it started the month with, then raised or brought down so each stream adds up to its requirement. EGP before VAT."
        }
      >
        <MonthPicker month={month} />
        <TargetsExport
          monthLabel={monthLabel.format(new Date(`${month}T00:00:00Z`))}
          perPm={!pmView || leads}
          rows={rows}
        />
        <Badge variant={issued ? "default" : "secondary"}>
          {issued ? "Issued" : generated ? "Draft" : "Not generated"}
        </Badge>
      </PageHeader>

      {admin ? (
        // One slim band, so the list below starts higher on the screen.
        <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">
            {locked
              ? `Issued ${formatDateTime(state?.issued_at)}. The month has ended: it no longer changes.`
              : issued
                ? `Issued ${formatDateTime(state?.issued_at)}: each PM sees their targets. Until the month ends you can still reset and recalculate, for every PM or the ones you choose; they see the change at once.`
                : "Enter the requirement, generate, adjust any case, then issue. Until issued, PMs see nothing."}
          </p>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <RequirementForm month={month} values={requirements} locked={locked} />
            {!locked ? (
              <MonthActions
                month={month}
                generated={generated}
                issued={issued}
                overrides={overrides}
                pms={pmChoices}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <TargetFilters
        path="/targets"
        month={month}
        stream={stream}
        noPm={everyRow.some((t) => splitNames(t.pm_names).length === 0)}
        noContractor={everyRow.some((t) => !t.contractor)}
        pms={pmOptions}
        hidePm={pmView && !leads}
        contractors={contractorOptions}
      />

      {overall ? (
        // After + Before together: the same figures as the totals row of the list
        <div data-overall className="rounded-lg border bg-card px-4 py-3">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
            <h2 className="text-sm font-medium">Overall (After + Before Delivery)</h2>
            <p className="text-xs text-muted-foreground">
              {overall.cases} case{overall.cases === 1 ? "" : "s"} with a target
              {overall.extra > 0 ? ` · ${overall.extra} more with progress and no target` : ""}
              {filtered ? " · in this view" : ""}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Target</dt>
              <dd className="font-medium tabular-nums">EGP {formatEgp(sums.targetEgp)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Achieved so far</dt>
              <dd className="font-medium tabular-nums">
                EGP {formatEgp(sums.achievedEgp)}
                {sums.targetEgp > 0 ? (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    ({formatPercent(sums.achievedEgp / sums.targetEgp, 0)})
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Difference</dt>
              <dd className={cn("font-medium tabular-nums", tone(sums.diffEgp))}>
                EGP {formatEgp(sums.diffEgp)}
              </dd>
            </div>
            {!filtered && overall.requirement !== undefined ? (
              <>
                <div>
                  <dt className="text-xs text-muted-foreground">Requirement</dt>
                  <dd className="tabular-nums">EGP {formatEgp(overall.requirement)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Gap to the requirement</dt>
                  <dd
                    className={overall.gap > 0 ? "tabular-nums text-destructive" : "tabular-nums"}
                  >
                    EGP {formatEgp(overall.gap)}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {totals.map((t) => (
          <div key={t.stream} className="rounded-lg border bg-card px-4 py-3">
            <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
              <h2 className="text-sm font-medium">{STREAM_LABELS[t.stream]}</h2>
              <p className="text-xs text-muted-foreground">
                {t.cases} case{t.cases === 1 ? "" : "s"} with a target
                {t.extra > 0 ? ` · ${t.extra} more with progress and no target` : ""}
                {filtered || stream ? " · in this view" : ""}
              </p>
            </div>
            <div>
              <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Target</dt>
                  <dd className="font-medium tabular-nums">EGP {formatEgp(t.review.targetEgp)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Achieved so far</dt>
                  <dd className="font-medium tabular-nums">
                    EGP {formatEgp(t.review.achievedEgp)}
                    {t.review.targetEgp > 0 ? (
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        ({formatPercent(t.review.achievedEgp / t.review.targetEgp, 0)})
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Difference</dt>
                  <dd className={cn("tabular-nums", tone(t.review.diffEgp))}>
                    EGP {formatEgp(t.review.diffEgp)}
                  </dd>
                </div>
                {!filtered && admin ? (
                  <>
                    <div>
                      <dt className="text-xs text-muted-foreground">From the dates</dt>
                      <dd className="tabular-nums">EGP {formatEgp(t.deadline)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t.raised < 0
                          ? "Brought down to the requirement"
                          : "Raised for the requirement"}
                      </dt>
                      <dd className="tabular-nums">EGP {formatEgp(t.raised)}</dd>
                    </div>
                  </>
                ) : null}
                {!filtered && t.requirement !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Requirement</dt>
                    <dd className="tabular-nums">EGP {formatEgp(t.requirement)}</dd>
                  </div>
                ) : null}
                {!filtered && t.gap !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Gap to the requirement</dt>
                    <dd className={t.gap > 0 ? "tabular-nums text-destructive" : "tabular-nums"}>
                      EGP {formatEgp(t.gap)}
                    </dd>
                  </div>
                ) : null}
                {!filtered && t.actual !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Actual (finance)</dt>
                    <dd className="tabular-nums">EGP {formatEgp(t.actual)}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </div>
        ))}
      </div>

      {noStream.length > 0 ? (
        <p
          data-no-stream={noStream.length}
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-900"
        >
          {noStream.length} case{noStream.length === 1 ? "" : "s"} with progress this month (EGP{" "}
          {formatEgp(noStreamEgp)}) {noStream.length === 1 ? "has" : "have"} no stream (Before /
          After Delivery): counted in the list and its totals below, in neither box above
          {admin ? ". Set the stream on the case to move it into its box." : "."}
        </p>
      ) : null}

      {/* Enlarge lays the list over the whole screen, as on the cases list (plan 050). */}
      <Enlarge title="Targets">
        <TargetsTable
          rows={rows}
          sums={sums}
          contractorSums={contractorSums}
          month={month}
          hasActuals={Boolean(actuals?.available)}
          canChange={admin && !locked}
          inView={Boolean(pm || contractor || stream)}
          emptyText={
            everyRow.length === 0
              ? pmView
                ? "No targets issued for this month on your cases yet."
                : "No targets for this month yet."
              : "No targets match this choice."
          }
        />
      </Enlarge>
    </div>
  );
}

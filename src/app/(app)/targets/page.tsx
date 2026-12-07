import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { myPmScope } from "@/features/teams/queries";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { STREAM_LABELS } from "@/features/cases/labels";
import { canSeeFinance } from "@/features/finance/queries";
import { MonthActions } from "@/features/targets/components/month-actions";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { OverrideCell } from "@/features/targets/components/override-cell";
import { RequirementForm } from "@/features/targets/components/requirement-form";
import { TargetFilters } from "@/features/targets/components/target-filters";
import { TargetsExport } from "@/features/targets/components/targets-export";
import {
  contractorSideByCase,
  contractorTargetFigures,
  pmTargetFigures,
  splitNames,
  totalFigures,
} from "@/features/targets/progress";
import { listContractorTargets } from "@/features/contractor-targets/queries";
import {
  getActuals,
  getRequirements,
  getTargetMonth,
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
  const [state, targets, contractorRows, requirements, actuals] = await Promise.all([
    getTargetMonth(month),
    // RLS: a PM gets the targets of their own cases, once the month is issued
    listMonthTargets(month),
    listContractorTargets(month),
    finance ? getRequirements(month) : Promise.resolve({} as Record<string, number>),
    finance ? getActuals(month) : Promise.resolve(null),
  ]);
  const issued = state?.status === "issued";
  const generated = targets.length > 0;
  const overrides = targets.filter((t) => t.override_pct !== null).length;

  // The table follows the PM / contractor filter; the cards above stay whole-month.
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const pm = first(raw.pm) ?? "";
  const contractor = first(raw.contractor) ?? "";
  const streamParam = first(raw.stream) ?? "";
  const stream = STREAMS.find((value) => value === streamParam) ?? "";
  const pmOptions = [...new Set(targets.flatMap((t) => splitNames(t.pm_names)))].sort();
  const contractorOptions = [
    ...new Set(targets.map((t) => t.contractor).filter((c): c is string => Boolean(c))),
  ].sort();
  const shown = targets
    .filter((t) => !stream || t.stream === stream)
    .filter((t) => !pm || splitNames(t.pm_names).includes(pm))
    .filter((t) => !contractor || t.contractor === contractor)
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
  const signed = (value: number | null, digits = 1) =>
    value === null ? "—" : `${value > 0 ? "+" : ""}${formatPercent(value, digits)}`;
  const tone = (value: number | null) =>
    value === null || Math.abs(value) < 0.0005
      ? undefined
      : value < 0
        ? "text-destructive"
        : "text-emerald-700";
  const extraCols = (actuals?.available ? 1 : 0) + (admin && !issued ? 1 : 0);

  const totals = STREAMS.map((stream) => {
    const rows = targets.filter((t) => t.stream === stream);
    const egp = (pick: (t: (typeof rows)[number]) => number) =>
      rows.reduce((sum, t) => sum + pick(t) * Number(t.amount_before_vat_egp ?? 0), 0);
    const final = egp((t) => Number(t.final_pct ?? 0));
    const requirement = requirements[stream];
    return {
      stream,
      cases: rows.length,
      deadline: egp((t) => Number(t.deadline_pct ?? 0)),
      raised: egp((t) => Number(t.raised_pct ?? 0)),
      final,
      requirement,
      gap: requirement !== undefined ? Math.max(0, requirement - final) : undefined,
      actual: actuals?.available ? (actuals.byStream[stream] ?? 0) : undefined,
    };
  });

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title={pmView ? (leads ? "My team's targets" : "My targets") : "Targets"}
        description={
          pmView
            ? "Your cases' targets for the month, against the progress now, with the contractor's target on the same case. EGP before VAT."
            : "Each case's progress to add this month, late and nearest finish first, then raised to meet the requirement. EGP before VAT."
        }
      >
        <MonthPicker month={month} />
        <TargetsExport
          monthLabel={monthLabel.format(new Date(`${month}T00:00:00Z`))}
          perPm={!pmView || leads}
          rows={shown.map(({ t, figures, value }) => {
            const side = contractorSide.get(t.case_id ?? "");
            return {
              pm: t.pm_names ?? "Unassigned",
              unit: t.unit_code ?? "",
              caseRef: t.case_ref ?? "",
              scope: t.scope ?? "",
              stream: t.stream ? STREAM_LABELS[t.stream] : "",
              contractor: t.contractor ?? "",
              deadline: t.deadline_date ?? "",
              invoiceEgp: value,
              start: figures.start,
              toAdd: figures.target - figures.start,
              target: figures.target,
              now: figures.now,
              targetEgp: figures.targetEgp,
              achievedEgp: figures.achievedEgp,
              contractorTarget: side ? side.target : null,
              contractorNow: side ? side.now : null,
            };
          })}
        />
        <Badge variant={issued ? "default" : "secondary"}>
          {issued ? "Issued" : generated ? "Draft" : "Not generated"}
        </Badge>
      </PageHeader>

      {admin ? (
        <Card>
          <CardHeader>
            <CardTitle>{monthLabel.format(new Date(`${month}T00:00:00Z`))}</CardTitle>
            <CardDescription>
              {issued
                ? `Issued ${formatDateTime(state?.issued_at)}. It no longer changes; each PM sees their targets.`
                : "Enter the requirement, generate, adjust any case, then issue. Until issued, PMs see nothing."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <RequirementForm month={month} values={requirements} locked={issued} />
            {!issued ? (
              <MonthActions month={month} generated={generated} overrides={overrides} />
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {totals.map((t) => (
          <Card key={t.stream}>
            <CardHeader>
              <CardTitle>{STREAM_LABELS[t.stream]}</CardTitle>
              <CardDescription>{t.cases} cases with a target</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Deadlines</dt>
                  <dd className="tabular-nums">EGP {formatEgp(t.deadline)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Raised for the requirement</dt>
                  <dd className="tabular-nums">EGP {formatEgp(t.raised)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Final target</dt>
                  <dd className="font-medium tabular-nums">EGP {formatEgp(t.final)}</dd>
                </div>
                {t.requirement !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Requirement</dt>
                    <dd className="tabular-nums">EGP {formatEgp(t.requirement)}</dd>
                  </div>
                ) : null}
                {t.gap !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Gap (cannot be met)</dt>
                    <dd className={t.gap > 0 ? "tabular-nums text-destructive" : "tabular-nums"}>
                      EGP {formatEgp(t.gap)}
                    </dd>
                  </div>
                ) : null}
                {t.actual !== undefined ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Actual (finance)</dt>
                    <dd className="tabular-nums">EGP {formatEgp(t.actual)}</dd>
                  </div>
                ) : null}
              </dl>
            </CardContent>
          </Card>
        ))}
      </div>

      <TargetFilters
        path="/targets"
        month={month}
        pm={pm}
        contractor={contractor}
        stream={stream}
        pms={pmOptions}
        hidePm={pmView && !leads}
        contractors={contractorOptions}
      />

      <ScrollTable minWidth={1950 + extraCols * 150}>
        <colgroup>
          {[150, 150, 170, 110, 80, 90, 80, 80, 80, 110, 110, 120, 120, 120, 120].map(
            (width, index) => (
              <col key={index} style={{ width: `${width}px` }} />
            ),
          )}
          {actuals?.available ? <col style={{ width: "120px" }} /> : null}
          {admin && !issued ? <col style={{ width: "170px" }} /> : null}
        </colgroup>
        <TableHeader className={STICKY_HEAD}>
          <TableRow>
            <TableHead>Case</TableHead>
            <TableHead>PM</TableHead>
            <TableHead>Contractor</TableHead>
            <TableHead>Deadline</TableHead>
            <TableHead className="text-right" title="Progress at the start of the month">
              At start
            </TableHead>
            <TableHead className="text-right" title="Progress to add this month">
              To add
            </TableHead>
            <TableHead className="text-right" title="Progress the target asks for">
              Target
            </TableHead>
            <TableHead className="text-right" title="Progress now">
              Now
            </TableHead>
            <TableHead className="text-right" title="Now minus target">
              Difference
            </TableHead>
            <TableHead
              className="text-right"
              title="The progress the contractor's own target asks for on this case"
            >
              Contractor target
            </TableHead>
            <TableHead className="text-right" title="The contractor's progress from their invoices">
              Contractor now
            </TableHead>
            <TableHead className="text-right">Target EGP</TableHead>
            <TableHead className="text-right" title="Value gained since the start of the month">
              Achieved EGP
            </TableHead>
            <TableHead className="text-right" title="Achieved minus target">
              Difference EGP
            </TableHead>
            <TableHead className="text-right" title="Invoice amount before VAT">
              Invoice EGP
            </TableHead>
            {actuals?.available ? <TableHead className="text-right">Actual EGP</TableHead> : null}
            {admin && !issued ? <TableHead>Override</TableHead> : null}
          </TableRow>
          {/* Totals of the rows in view; progress is weighted by invoice amount. */}
          <TableRow className="bg-muted/60 text-xs font-medium hover:bg-muted/60">
            <TableHead className="h-8 text-foreground" colSpan={4}>
              {sums.rows.toLocaleString("en-GB")} case{sums.rows === 1 ? "" : "s"}
              {pm || contractor || stream ? " in this view" : ""}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatPercent(sums.start, 1)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {sums.target === null || sums.start === null
                ? "—"
                : `+${formatPercent(sums.target - sums.start, 1)}`}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatPercent(sums.target, 1)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatPercent(sums.now, 1)}
            </TableHead>
            <TableHead className={cn("h-8 text-right tabular-nums", tone(sums.diff))}>
              {signed(sums.diff)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatPercent(contractorSums.target, 1)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatPercent(contractorSums.now, 1)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatEgp(sums.targetEgp)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatEgp(sums.achievedEgp)}
            </TableHead>
            <TableHead className={cn("h-8 text-right tabular-nums", tone(sums.diffEgp))}>
              {formatEgp(sums.diffEgp)}
            </TableHead>
            <TableHead className="h-8 text-right text-foreground tabular-nums">
              {formatEgp(sums.value)}
            </TableHead>
            {extraCols > 0 ? <TableHead className="h-8" colSpan={extraCols} /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={15 + extraCols}
                className="h-24 text-center text-muted-foreground"
              >
                {targets.length === 0
                  ? pmView
                    ? "No targets issued for this month on your cases yet."
                    : "No targets for this month yet."
                  : "No targets match this choice."}
              </TableCell>
            </TableRow>
          ) : (
            shown.map(({ t, figures }) => (
              <TableRow key={t.case_id}>
                <TableCell className="truncate">
                  <Link href={`/cases/${t.case_id}`} className="font-medium hover:underline">
                    {t.case_ref}
                  </Link>
                  <div className="truncate text-xs text-muted-foreground" title={t.scope ?? ""}>
                    {t.unit_code ?? "—"} · {t.scope ?? "—"}
                  </div>
                </TableCell>
                <TableCell className="truncate" title={t.pm_names ?? ""}>
                  {t.pm_names ?? "Unassigned"}
                  <div className="truncate text-xs text-muted-foreground">
                    {t.stream ? STREAM_LABELS[t.stream] : "—"}
                  </div>
                </TableCell>
                <TableCell className="truncate" title={t.contractor ?? ""}>
                  {t.contractor ?? "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatDate(t.deadline_date)}
                  {t.deadline_date && t.deadline_date < month ? (
                    <div className="text-xs text-destructive">late</div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(figures.start)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  +{formatPercent(t.final_pct, 1)}
                  <div
                    className="truncate text-xs text-muted-foreground"
                    title={
                      t.override_pct !== null
                        ? (t.override_note ?? "")
                        : "Deadline part, and the part raised to meet the requirement"
                    }
                  >
                    {t.override_pct !== null
                      ? "overridden"
                      : Number(t.raised_pct) > 0
                        ? `${formatPercent(t.deadline_pct, 1)} + ${formatPercent(t.raised_pct, 1)}`
                        : "deadline"}
                  </div>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {formatPercent(figures.target, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(figures.now, 1)}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(figures.diff))}>
                  {signed(figures.diff)}
                </TableCell>
                {(() => {
                  const side = contractorSide.get(t.case_id ?? "");
                  if (!side) {
                    return (
                      <>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                        <TableCell className="text-right text-muted-foreground">—</TableCell>
                      </>
                    );
                  }
                  return (
                    <>
                      <TableCell className="text-right tabular-nums" title={side.detail}>
                        {formatPercent(side.target, 1)}
                        {side.agreements > 1 ? (
                          <div className="text-xs text-muted-foreground">
                            {side.agreements} agreements
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell
                        className={cn("text-right tabular-nums", tone(side.now - side.target))}
                        title={side.detail}
                      >
                        {formatPercent(side.now, 1)}
                      </TableCell>
                    </>
                  );
                })()}
                <TableCell className="text-right tabular-nums">
                  {formatEgp(figures.targetEgp)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(figures.achievedEgp)}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(figures.diffEgp))}>
                  {formatEgp(figures.diffEgp)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatEgp(Number(t.amount_before_vat_egp ?? 0))}
                </TableCell>
                {actuals?.available ? (
                  <TableCell className="text-right tabular-nums">
                    {actuals.byCase.has(t.case_id ?? "")
                      ? formatEgp(actuals.byCase.get(t.case_id ?? ""))
                      : "—"}
                  </TableCell>
                ) : null}
                {admin && !issued ? (
                  <TableCell>
                    <OverrideCell
                      month={month}
                      caseId={t.case_id ?? ""}
                      current={
                        t.override_pct === null
                          ? null
                          : Math.round(Number(t.override_pct) * 10000) / 100
                      }
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            ))
          )}
        </TableBody>
      </ScrollTable>
    </div>
  );
}

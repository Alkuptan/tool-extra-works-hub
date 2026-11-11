import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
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
import { STREAM_LABELS } from "@/features/cases/labels";
import { canSeeFinance } from "@/features/finance/queries";
import { MonthActions } from "@/features/targets/components/month-actions";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { OverrideCell } from "@/features/targets/components/override-cell";
import { RequirementForm } from "@/features/targets/components/requirement-form";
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
  const user = await requireRolePage("admin", "member");
  const raw = await searchParams;
  const month = monthFromParam(
    Array.isArray(raw.month) ? raw.month[0] : raw.month,
    currentMonthInCairo(),
  );
  const admin = user.role === "admin";

  const finance = await canSeeFinance();
  const [state, targets, requirements, actuals] = await Promise.all([
    getTargetMonth(month),
    listMonthTargets(month),
    finance ? getRequirements(month) : Promise.resolve({} as Record<string, number>),
    finance ? getActuals(month) : Promise.resolve(null),
  ]);
  const issued = state?.status === "issued";
  const generated = targets.length > 0;
  const overrides = targets.filter((t) => t.override_pct !== null).length;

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
    <div className="space-y-6">
      <PageHeader
        title="Targets"
        description="Each case's progress to add this month, deadlines first, then raised to meet the requirement. EGP before VAT."
      >
        <MonthPicker month={month} />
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

      <Table className="table-fixed" style={{ minWidth: "1240px" }}>
        <colgroup>
          <col style={{ width: "120px" }} />
          <col style={{ width: "150px" }} />
          <col style={{ width: "120px" }} />
          <col style={{ width: "110px" }} />
          <col style={{ width: "80px" }} />
          <col style={{ width: "90px" }} />
          <col style={{ width: "80px" }} />
          <col style={{ width: "90px" }} />
          <col style={{ width: "120px" }} />
          {actuals?.available ? <col style={{ width: "120px" }} /> : null}
          {admin && !issued ? <col style={{ width: "170px" }} /> : null}
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Case</TableHead>
            <TableHead>PM</TableHead>
            <TableHead>Stream</TableHead>
            <TableHead>Deadline</TableHead>
            <TableHead className="text-right">Now</TableHead>
            <TableHead className="text-right">Deadline part</TableHead>
            <TableHead className="text-right">Raised</TableHead>
            <TableHead className="text-right">Final</TableHead>
            <TableHead className="text-right">Final EGP</TableHead>
            {actuals?.available ? <TableHead className="text-right">Actual EGP</TableHead> : null}
            {admin && !issued ? <TableHead>Override</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {targets.length === 0 ? (
            <TableRow>
              <TableCell colSpan={11} className="h-24 text-center text-muted-foreground">
                No targets for this month yet.
              </TableCell>
            </TableRow>
          ) : (
            targets.map((t) => (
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
                </TableCell>
                <TableCell className="truncate">
                  {t.stream ? STREAM_LABELS[t.stream] : "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(t.deadline_date)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(t.current_poc)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(t.deadline_pct, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {Number(t.raised_pct) > 0 ? formatPercent(t.raised_pct, 1) : "—"}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {formatPercent(t.final_pct, 1)}
                  {t.override_pct !== null ? (
                    <div
                      className="truncate text-xs font-normal text-muted-foreground"
                      title={t.override_note ?? ""}
                    >
                      overridden
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatEgp(t.final_egp)}</TableCell>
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
      </Table>
    </div>
  );
}

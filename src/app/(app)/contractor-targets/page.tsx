import { pickAllows, readPick } from "@/lib/picks";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { Enlarge } from "@/components/enlarge";
import { formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { currentMonthInCairo, monthFromParam } from "@/features/targets/schema";
import { ContractorMonthActions } from "@/features/contractor-targets/components/contractor-month-actions";
import { ContractorOverrideCell } from "@/features/contractor-targets/components/contractor-override-cell";
import { EngineerExport } from "@/features/contractor-targets/components/engineer-export";
import { ProgressUpload } from "@/features/contractor-targets/components/progress-upload";
import { Button } from "@/components/ui/button";
import { ReviewExport } from "@/features/contractor-targets/components/review-export";
import {
  getContractorMonth,
  listContractorTargets,
  recentProgressUploads,
  type ContractorTargetRow,
} from "@/features/contractor-targets/queries";

export const metadata = { title: "Contractor targets" };

import { TargetFilters } from "@/features/targets/components/target-filters";
import { contractorTargetFigures, splitNames, totalFigures } from "@/features/targets/progress";
import { cn } from "@/lib/utils";

type SearchParams = Record<string, string | string[] | undefined>;

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const n = (v: number | null | undefined) => Number(v ?? 0);

/** Totals of a set of agreements: EGP adds up, progress is weighted by agreement value. */
function totals(rows: ContractorTargetRow[]) {
  const sums = totalFigures(
    rows.map((r) => ({ figures: contractorTargetFigures(r), value: n(r.value_egp) })),
  );
  return {
    ...sums,
    targetPoc: sums.target,
    agreements: sums.rows,
    target: sums.targetEgp,
    achieved: sums.achievedEgp,
  };
}

const signed = (value: number | null) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${formatPercent(value, 1)}`;
const tone = (value: number | null) =>
  value === null || Math.abs(value) < 0.0005
    ? undefined
    : value < 0
      ? "text-destructive"
      : "text-emerald-700";

function groupBy<T>(rows: T[], key: (r: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    out.set(k, [...(out.get(k) ?? []), r]);
  }
  return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

export default async function ContractorTargetsPage({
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

  const showAll = raw.all === "1";
  const openKey = typeof raw.open === "string" ? raw.open : "";
  const [state, allRows, uploads] = await Promise.all([
    getContractorMonth(month),
    listContractorTargets(month),
    admin ? recentProgressUploads() : Promise.resolve([]),
  ]);
  // Agreements with nothing to add this month are left out unless asked for.
  // The PM / contractor filter narrows everything below it.
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  // tick lists (plan 090): several PMs / contractors, or all but some
  const pm = readPick(first(raw.pm));
  const contractorFilter = readPick(first(raw.contractor));
  const pmOptions = [...new Set(allRows.flatMap((r) => splitNames(r.pm_names)))].sort();
  const contractorOptions = [
    ...new Set(allRows.map((r) => r.contractor).filter((c): c is string => Boolean(c))),
  ].sort();
  const inView = allRows
    .filter((r) => pickAllows(pm, splitNames(r.pm_names)))
    .filter((r) => pickAllows(contractorFilter, r.contractor ? [r.contractor] : []));
  const rows = showAll
    ? inView
    : inView.filter(
        (r) => Number(r.final_pct ?? 0) > Number(r.current_poc ?? 0) || r.override_pct !== null,
      );
  const hidden = inView.length - rows.length;
  /** A link to this page that keeps the month and the filters. */
  const pageHref = (extra: Record<string, string> = {}) => {
    const params = new URLSearchParams({ month: month.slice(0, 7) });
    for (const key of ["pm", "contractor"] as const) {
      const text = first(raw[key]);
      if (text) params.set(key, text);
    }
    for (const [key, value] of Object.entries(extra)) params.set(key, value);
    return `/contractor-targets?${params}`;
  };
  const issued = state?.status === "issued";
  const generated = allRows.length > 0;
  const overrides = allRows.filter((r) => r.override_pct !== null).length;
  const label = monthLabel.format(new Date(`${month}T00:00:00Z`));
  const byContractor = groupBy(rows, (r) => r.contractor ?? "—");
  const all = totals(rows);

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Contractor targets"
        description="Each contractor agreement's progress target for the month end. Amounts are agreement value in EGP."
      >
        {admin ? (
          <Button asChild size="sm" variant="outline">
            <Link href="/contractor-targets/invoices">Review contractor invoices</Link>
          </Button>
        ) : null}
        <ReviewExport />
        <MonthPicker month={month} />
        <Badge variant={issued ? "default" : "secondary"}>
          {issued ? "Issued" : generated ? "Draft" : "Not generated"}
        </Badge>
      </PageHeader>

      {admin ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Contractor progress</CardTitle>
              <CardDescription>
                From the contractors&apos; invoices, once a month: download the template, fill it,
                upload it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgressUpload />
              {uploads.length > 0 ? (
                <div className="text-muted-foreground text-xs">
                  <p className="text-foreground font-medium">Recent uploads</p>
                  {uploads.map((u) => (
                    <p key={u.id}>
                      {formatDateTime(u.uploaded_at)} · {u.file_name} · {u.agreements_changed}{" "}
                      progress changes · {u.engineers_changed} engineer changes
                    </p>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{label}</CardTitle>
              <CardDescription>
                {issued
                  ? `Issued ${formatDateTime(state?.issued_at)}. It no longer changes.`
                  : "Generate after the month's PM targets (each proposal is the PM's target on the same case), adjust any agreement, then issue."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!issued ? (
                <ContractorMonthActions month={month} generated={generated} overrides={overrides} />
              ) : (
                <p className="text-muted-foreground text-sm">
                  Upload next month&apos;s progress to see what each contractor achieved.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!generated ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {admin
              ? "No contractor targets for this month yet."
              : "No contractor targets issued for this month on your cases."}
          </CardContent>
        </Card>
      ) : (
        <>
          <TargetFilters
            path="/contractor-targets"
            month={month}
            noPm={allRows.some((r) => splitNames(r.pm_names).length === 0)}
            noContractor={allRows.some((r) => !r.contractor)}
            pms={pmOptions}
            contractors={contractorOptions}
          />
          <Card>
            <CardHeader>
              <CardTitle>By contractor</CardTitle>
              <CardDescription>
                Progress is the contractor&apos;s own, from their invoices. Achieved = the value of
                progress invoiced since the targets were set; difference = achieved minus target.
                {hidden > 0 ? (
                  <>
                    {" "}
                    {hidden} agreements with nothing to add are not listed —{" "}
                    <Link href={pageHref({ all: "1" })} className="underline underline-offset-4">
                      show all
                    </Link>
                    .
                  </>
                ) : showAll ? (
                  <>
                    {" "}
                    <Link href={pageHref()} className="underline underline-offset-4">
                      Hide agreements with nothing to add
                    </Link>
                    .
                  </>
                ) : null}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Enlarge lays the table over the whole screen, as on Targets (plan 060). */}
              <Enlarge title="By contractor">
                <div className="min-h-0 flex-1 overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contractor</TableHead>
                        <TableHead className="text-right">Agreements</TableHead>
                        <TableHead className="text-right">At start</TableHead>
                        <TableHead className="text-right">Target</TableHead>
                        <TableHead className="text-right">Invoiced now</TableHead>
                        <TableHead className="text-right">Difference</TableHead>
                        <TableHead className="text-right">Target (EGP)</TableHead>
                        <TableHead className="text-right">Achieved (EGP)</TableHead>
                        <TableHead className="text-right">Difference (EGP)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <SortBody>
                      {[["Total", rows] as [string, ContractorTargetRow[]], ...byContractor].map(
                        ([name, list], index) => {
                          const t = index === 0 ? all : totals(list);
                          return (
                            <TableRow
                              key={index === 0 ? "__total" : name}
                              // the total stays on top when the list is sorted
                              data-sort-fixed={index === 0 ? "" : undefined}
                              className={index === 0 ? "bg-muted/60 font-medium" : undefined}
                            >
                              <TableCell>{index === 0 ? "Total in view" : name}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {t.agreements}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatPercent(t.start, 1)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatPercent(t.targetPoc, 1)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatPercent(t.now, 1)}
                              </TableCell>
                              <TableCell className={cn("text-right tabular-nums", tone(t.diff))}>
                                {signed(t.diff)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatEgp(t.targetEgp)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatEgp(t.achievedEgp)}
                              </TableCell>
                              <TableCell className={cn("text-right tabular-nums", tone(t.diffEgp))}>
                                {formatEgp(t.diffEgp)}
                              </TableCell>
                            </TableRow>
                          );
                        },
                      )}
                    </SortBody>
                  </Table>
                </div>
              </Enlarge>
            </CardContent>
          </Card>

          {byContractor.map(([contractor, list]) => (
            <Card key={contractor}>
              <CardHeader>
                <CardTitle>{contractor}</CardTitle>
                <CardDescription>
                  By site engineer. Click one to see its agreements.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {groupBy(list, (r) => r.site_engineer ?? "No site engineer").map(
                  ([engineer, items]) => {
                    const t = totals(items);
                    // Only the opened engineer's agreements are built: the whole
                    // list at once made an 800 KB page (DECISIONS 0030).
                    const key = `${contractor}::${engineer}`;
                    const isOpen = openKey === key;
                    const extra: Record<string, string> = {};
                    if (showAll) extra.all = "1";
                    if (!isOpen) extra.open = key;
                    return (
                      <div
                        key={engineer}
                        className="rounded-md border"
                        id={isOpen ? "open" : undefined}
                      >
                        <Link
                          href={`${pageHref(extra)}${isOpen ? "" : "#open"}`}
                          scroll={false}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-muted/50"
                        >
                          <span className="font-medium">
                            {isOpen ? "▾" : "▸"} {engineer}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {t.agreements} agreements · target EGP {formatEgp(t.target)} · achieved
                            EGP {formatEgp(t.achieved)}
                          </span>
                        </Link>
                        {isOpen ? (
                          <div className="px-3 pb-3">
                            <Enlarge title={`${contractor} · ${engineer}`}>
                              <div className="min-h-0 flex-1 space-y-2 overflow-auto">
                                <div className="flex justify-end">
                                  <EngineerExport
                                    contractor={contractor}
                                    engineer={engineer}
                                    monthLabel={label}
                                    rows={items.map((r) => ({
                                      unit: r.unit_code ?? "",
                                      caseRef: r.case_ref ?? "",
                                      scope: r.scope ?? "",
                                      agreement: r.agreement_ref ?? "",
                                      value: n(r.value_egp),
                                      current: n(r.current_poc),
                                      target: n(r.final_pct),
                                      targetEgp: n(r.target_egp),
                                    }))}
                                  />
                                </div>
                                <Table className="min-w-[1500px]">
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Unit</TableHead>
                                      <TableHead>Case · scope</TableHead>
                                      <TableHead>Agreement</TableHead>
                                      <TableHead className="text-right">Value</TableHead>
                                      <TableHead className="text-right">At start</TableHead>
                                      <TableHead className="text-right">Target</TableHead>
                                      <TableHead className="text-right">Invoiced now</TableHead>
                                      <TableHead className="text-right">Difference</TableHead>
                                      <TableHead className="text-right">Target EGP</TableHead>
                                      <TableHead className="text-right">Achieved EGP</TableHead>
                                      <TableHead className="text-right">Difference EGP</TableHead>
                                      <TableHead>PM</TableHead>
                                      <TableHead
                                        className="text-right"
                                        title="The PM's own progress figure on the case, to compare"
                                      >
                                        PM progress
                                      </TableHead>
                                      {admin && !issued ? <TableHead /> : null}
                                    </TableRow>
                                    <TableRow className="bg-muted/60 text-xs font-medium hover:bg-muted/60">
                                      <TableHead className="h-8 text-foreground" colSpan={3}>
                                        {t.agreements} agreement{t.agreements === 1 ? "" : "s"}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatEgp(t.value)}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatPercent(t.start, 1)}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatPercent(t.targetPoc, 1)}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatPercent(t.now, 1)}
                                      </TableHead>
                                      <TableHead
                                        className={cn("h-8 text-right tabular-nums", tone(t.diff))}
                                      >
                                        {signed(t.diff)}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatEgp(t.targetEgp)}
                                      </TableHead>
                                      <TableHead className="h-8 text-right text-foreground tabular-nums">
                                        {formatEgp(t.achievedEgp)}
                                      </TableHead>
                                      <TableHead
                                        className={cn(
                                          "h-8 text-right tabular-nums",
                                          tone(t.diffEgp),
                                        )}
                                      >
                                        {formatEgp(t.diffEgp)}
                                      </TableHead>
                                      <TableHead
                                        className="h-8"
                                        colSpan={admin && !issued ? 3 : 2}
                                      />
                                    </TableRow>
                                  </TableHeader>
                                  <SortBody>
                                    {items.map((r) => {
                                      const f = contractorTargetFigures(r);
                                      return (
                                        <TableRow key={r.agreement_id}>
                                          <TableCell className="font-medium">
                                            {r.unit_code}
                                          </TableCell>
                                          <TableCell>
                                            {r.case_ref}
                                            <span className="text-muted-foreground block text-xs">
                                              {r.scope}
                                            </span>
                                          </TableCell>
                                          <TableCell>{r.agreement_ref}</TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatEgp(n(r.value_egp))}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatPercent(n(r.current_poc))}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatPercent(n(r.final_pct))}
                                            {r.override_pct !== null ? (
                                              <span
                                                className="text-muted-foreground block text-xs"
                                                title={r.override_note ?? undefined}
                                              >
                                                changed
                                              </span>
                                            ) : null}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatPercent(n(r.progress_now))}
                                          </TableCell>
                                          <TableCell
                                            className={cn("text-right tabular-nums", tone(f.diff))}
                                          >
                                            {signed(f.diff)}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatEgp(f.targetEgp)}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums">
                                            {formatEgp(f.achievedEgp)}
                                          </TableCell>
                                          <TableCell
                                            className={cn(
                                              "text-right tabular-nums",
                                              tone(f.diffEgp),
                                            )}
                                          >
                                            {formatEgp(f.diffEgp)}
                                          </TableCell>
                                          <TableCell className="text-xs">
                                            {r.pm_names ?? "—"}
                                          </TableCell>
                                          <TableCell className="text-right tabular-nums text-muted-foreground">
                                            {r.pm_poc_now === null
                                              ? "—"
                                              : formatPercent(n(r.pm_poc_now))}
                                          </TableCell>
                                          {admin && !issued ? (
                                            <TableCell>
                                              <ContractorOverrideCell
                                                month={month}
                                                agreementId={r.agreement_id!}
                                                current={
                                                  r.override_pct === null
                                                    ? null
                                                    : Math.round(n(r.override_pct) * 1000) / 10
                                                }
                                              />
                                            </TableCell>
                                          ) : null}
                                        </TableRow>
                                      );
                                    })}
                                  </SortBody>
                                </Table>
                              </div>
                            </Enlarge>
                          </div>
                        ) : null}
                      </div>
                    );
                  },
                )}
              </CardContent>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

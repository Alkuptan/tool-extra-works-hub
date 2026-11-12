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
import { formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { currentMonthInCairo, monthFromParam } from "@/features/targets/schema";
import { ContractorMonthActions } from "@/features/contractor-targets/components/contractor-month-actions";
import { ContractorOverrideCell } from "@/features/contractor-targets/components/contractor-override-cell";
import { EngineerExport } from "@/features/contractor-targets/components/engineer-export";
import { ProgressUpload } from "@/features/contractor-targets/components/progress-upload";
import {
  getContractorMonth,
  listContractorTargets,
  recentProgressUploads,
  type ContractorTargetRow,
} from "@/features/contractor-targets/queries";

export const metadata = { title: "Contractor targets" };

type SearchParams = Record<string, string | string[] | undefined>;

const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const n = (v: number | null | undefined) => Number(v ?? 0);

function totals(rows: ContractorTargetRow[]) {
  return {
    agreements: rows.length,
    target: rows.reduce((s, r) => s + n(r.target_egp), 0),
    achieved: rows.reduce((s, r) => s + n(r.achieved_egp), 0),
  };
}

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
  const rows = showAll
    ? allRows
    : allRows.filter(
        (r) => Number(r.final_pct ?? 0) > Number(r.current_poc ?? 0) || r.override_pct !== null,
      );
  const hidden = allRows.length - rows.length;
  const issued = state?.status === "issued";
  const generated = allRows.length > 0;
  const overrides = allRows.filter((r) => r.override_pct !== null).length;
  const label = monthLabel.format(new Date(`${month}T00:00:00Z`));
  const byContractor = groupBy(rows, (r) => r.contractor ?? "—");
  const all = totals(rows);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contractor targets"
        description="Each contractor agreement's progress target for the month end. Amounts are agreement value in EGP."
      >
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
          <Card>
            <CardHeader>
              <CardTitle>By contractor</CardTitle>
              <CardDescription>
                Achieved = progress invoiced since the targets were set, up to the target.
                {hidden > 0 ? (
                  <>
                    {" "}
                    {hidden} agreements with nothing to add are not listed —{" "}
                    <Link
                      href={`/contractor-targets?month=${month.slice(0, 7)}&all=1`}
                      className="underline underline-offset-4"
                    >
                      show all
                    </Link>
                    .
                  </>
                ) : showAll ? (
                  <>
                    {" "}
                    <Link
                      href={`/contractor-targets?month=${month.slice(0, 7)}`}
                      className="underline underline-offset-4"
                    >
                      Hide agreements with nothing to add
                    </Link>
                    .
                  </>
                ) : null}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Contractor</TableHead>
                    <TableHead className="text-right">Agreements</TableHead>
                    <TableHead className="text-right">Target (EGP)</TableHead>
                    <TableHead className="text-right">Achieved (EGP)</TableHead>
                    <TableHead className="text-right">Achieved</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byContractor.map(([name, list]) => {
                    const t = totals(list);
                    return (
                      <TableRow key={name}>
                        <TableCell>{name}</TableCell>
                        <TableCell className="text-right tabular-nums">{t.agreements}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEgp(t.target)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEgp(t.achieved)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {t.target > 0 ? formatPercent(t.achieved / t.target) : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="font-medium">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right tabular-nums">{all.agreements}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(all.target)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(all.achieved)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {all.target > 0 ? formatPercent(all.achieved / all.target) : "—"}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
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
                    const params = new URLSearchParams({ month: month.slice(0, 7) });
                    if (showAll) params.set("all", "1");
                    if (!isOpen) params.set("open", key);
                    return (
                      <div
                        key={engineer}
                        className="rounded-md border"
                        id={isOpen ? "open" : undefined}
                      >
                        <Link
                          href={`/contractor-targets?${params}${isOpen ? "" : "#open"}`}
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
                          <div className="space-y-2 px-3 pb-3">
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
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Unit</TableHead>
                                  <TableHead>Case · scope</TableHead>
                                  <TableHead>Agreement</TableHead>
                                  <TableHead className="text-right">Value</TableHead>
                                  <TableHead className="text-right">At start</TableHead>
                                  <TableHead className="text-right">Target</TableHead>
                                  <TableHead className="text-right">Invoiced now</TableHead>
                                  <TableHead className="text-right">Target EGP</TableHead>
                                  <TableHead>PM</TableHead>
                                  {admin && !issued ? <TableHead /> : null}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {items.map((r) => (
                                  <TableRow key={r.agreement_id}>
                                    <TableCell className="font-medium">{r.unit_code}</TableCell>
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
                                    <TableCell className="text-right tabular-nums">
                                      {formatEgp(n(r.target_egp))}
                                    </TableCell>
                                    <TableCell className="text-xs">{r.pm_names ?? "—"}</TableCell>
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
                                ))}
                              </TableBody>
                            </Table>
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

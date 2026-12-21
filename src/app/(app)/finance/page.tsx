import { PhoneCards } from "@/components/phone-cards";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate, formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { STATUS_LABELS } from "@/features/cases/labels";
import { FinanceUploadForm } from "@/features/finance/components/upload-form";
import { FinanceViewerSwitch } from "@/features/finance/components/viewer-switch";
import {
  canSeeFinance,
  financeVisibleToViewers,
  listFinanceComparison,
  listFinanceUploads,
  type FinanceRow,
} from "@/features/finance/queries";
import { FINANCE_LISTS, type FinanceList } from "@/features/finance/schema";
import { FiguresForm } from "@/features/monthly-figures/components/figures-form";
import { getMonthFigures } from "@/features/monthly-figures/queries";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { currentMonthInCairo, monthFromParam } from "@/features/targets/schema";

const SYSTEM_NAMES: Record<string, string> = { GS: "Gouna Services", RE: "OD Real Estate" };
const SHOWN_PER_LIST = 200;

function sum(rows: FinanceRow[], pick: (r: FinanceRow) => number | null): number {
  return rows.reduce((total, r) => total + (pick(r) ?? 0), 0);
}

type SearchParams = Record<string, string | string[] | undefined>;

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireRolePage("admin", "member");
  // Viewers reach this page only when an admin has switched finance on.
  if (!(await canSeeFinance())) notFound();
  const admin = user.role === "admin";
  // The month's figures from finance are typed here (they were a page of their own).
  const raw = await searchParams;
  const month = monthFromParam(
    Array.isArray(raw.month) ? raw.month[0] : raw.month,
    currentMonthInCairo(),
  );
  const figures = admin ? await getMonthFigures(month) : null;
  const [rows, uploads, viewersOn] = await Promise.all([
    listFinanceComparison(),
    admin ? listFinanceUploads() : Promise.resolve([]),
    admin ? financeVisibleToViewers() : Promise.resolve(false),
  ]);

  const systems = (["GS", "RE"] as const).map((system) => {
    const all = rows.filter((r) => r.finance_system === system);
    const matched = all.filter((r) => r.in_register);
    return {
      system,
      asOf: all[0]?.as_of ?? null,
      file: all[0]?.file_name ?? null,
      lines: all.length,
      open: all.filter((r) => (r.finance_deferred ?? 0) > 0.5).length,
      matched: matched.length,
      finance: sum(matched, (r) => r.finance_deferred),
      pm: sum(matched, (r) => r.pm_deferred),
      unmatched: sum(
        all.filter((r) => !r.in_register),
        (r) => r.finance_deferred,
      ),
    };
  });

  const lists = (Object.keys(FINANCE_LISTS) as FinanceList[]).map((key) => {
    const hit = rows.filter((r) => r[key]);
    return {
      key,
      title: FINANCE_LISTS[key],
      rows: hit,
      total: sum(hit, (r) => r.finance_deferred),
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance"
        description="What finance still defers, against what the PMs' progress implies. VAT included."
      />

      {admin && figures ? (
        <Card>
          <CardHeader>
            <CardTitle>The month&apos;s figures from finance</CardTitle>
            <CardDescription>
              Actual revenue, deferred revenue, revenue and cost for gross profit, and the targets.
              They feed the dashboard. Sales come from the register.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <MonthPicker month={month} />
            {/* key: a new month starts a fresh form */}
            <FiguresForm key={month} month={month} figures={figures} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {systems.map((s) => (
          <Card key={s.system}>
            <CardHeader>
              <CardTitle>{SYSTEM_NAMES[s.system]}</CardTitle>
              <CardDescription>
                {s.asOf ? `As of ${formatDate(s.asOf)} · ${s.file}` : "No file uploaded yet."}
              </CardDescription>
            </CardHeader>
            {s.asOf ? (
              <CardContent>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {s.system === "GS" ? "Invoices" : "Quotations"} in the file
                    </dt>
                    <dd className="tabular-nums">
                      {s.lines.toLocaleString("en-GB")} ({s.open.toLocaleString("en-GB")} open)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Found in the register</dt>
                    <dd className="tabular-nums">{s.matched.toLocaleString("en-GB")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Finance deferred</dt>
                    <dd className="tabular-nums">EGP {formatEgp(s.finance)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">PM deferred</dt>
                    <dd className="tabular-nums">EGP {formatEgp(s.pm)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Difference (finance − PM)</dt>
                    <dd className="tabular-nums">EGP {formatEgp(s.finance - s.pm)}</dd>
                  </div>
                  {s.unmatched > 0 ? (
                    <div>
                      <dt className="text-xs text-muted-foreground">Not in the register</dt>
                      <dd className="tabular-nums">EGP {formatEgp(s.unmatched)}</dd>
                    </div>
                  ) : null}
                </dl>
              </CardContent>
            ) : null}
          </Card>
        ))}
      </div>

      {lists.map((list) => (
        <Card key={list.key}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {list.title}
              <Badge variant="secondary">{list.rows.length}</Badge>
            </CardTitle>
            <CardDescription>
              Finance deferred on these: EGP {formatEgp(list.total)}.
              {list.rows.length > SHOWN_PER_LIST
                ? ` The ${SHOWN_PER_LIST} largest differences are shown.`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PhoneCards>
              <Table className="table-fixed" style={{ minWidth: "980px" }}>
                <colgroup>
                  <col style={{ width: "140px" }} />
                  <col style={{ width: "120px" }} />
                  <col style={{ width: "120px" }} />
                  <col style={{ width: "90px" }} />
                  <col style={{ width: "90px" }} />
                  <col style={{ width: "140px" }} />
                  <col style={{ width: "140px" }} />
                  <col style={{ width: "140px" }} />
                </colgroup>
                <TableHeader>
                  <TableRow>
                    <TableHead>Case / finance line</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Finance POC</TableHead>
                    <TableHead className="text-right">PM POC</TableHead>
                    <TableHead className="text-right">Finance deferred</TableHead>
                    <TableHead className="text-right">PM deferred</TableHead>
                    <TableHead className="text-right">Difference</TableHead>
                  </TableRow>
                </TableHeader>
                <SortBody>
                  {list.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-16 text-center text-muted-foreground">
                        None.
                      </TableCell>
                    </TableRow>
                  ) : (
                    list.rows.slice(0, SHOWN_PER_LIST).map((r) => (
                      <TableRow key={`${r.finance_system}-${r.key_id}`}>
                        <TableCell className="truncate">
                          {r.case_id ? (
                            <Link
                              href={`/cases/${r.case_id}`}
                              className="font-medium hover:underline"
                            >
                              {r.case_ref}
                            </Link>
                          ) : (
                            <span className="font-medium">—</span>
                          )}
                          <div className="text-xs text-muted-foreground">
                            {r.finance_system === "GS" ? "Invoice" : "Quotation"} {r.key_id}
                            {r.case_count && r.case_count > 1 ? ` · ${r.case_count} invoices` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="truncate" title={r.unit_code ?? ""}>
                          {r.unit_code ?? "—"}
                        </TableCell>
                        <TableCell className="truncate">
                          {r.status ? STATUS_LABELS[r.status] : "Not in register"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPercent(r.finance_poc)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.in_register ? formatPercent(r.pm_poc) : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEgp(r.finance_deferred)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.in_register ? formatEgp(r.pm_deferred) : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.in_register ? formatEgp(r.difference) : "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </SortBody>
              </Table>
            </PhoneCards>
          </CardContent>
        </Card>
      ))}

      {admin ? (
        <Card>
          <CardHeader>
            <CardTitle>Upload and access</CardTitle>
            <CardDescription>
              Upload each month&apos;s files after finance closes the month. Earlier months are
              kept.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <FinanceUploadForm />
            <FinanceViewerSwitch on={viewersOn} />
            <PhoneCards>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>System</TableHead>
                    <TableHead>As of</TableHead>
                    <TableHead className="text-right">Rows</TableHead>
                    <TableHead className="text-right">Still deferred</TableHead>
                    <TableHead>Uploaded</TableHead>
                  </TableRow>
                </TableHeader>
                <SortBody>
                  {uploads.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-16 text-center text-muted-foreground">
                        Nothing uploaded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    uploads.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="max-w-72 truncate" title={u.file_name}>
                          {u.file_name}
                        </TableCell>
                        <TableCell>{u.finance_system}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatDate(u.as_of)}</TableCell>
                        <TableCell className="text-right tabular-nums">{u.row_count}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEgp(u.total_remaining)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {u.uploader?.full_name ?? "—"}, {formatDateTime(u.uploaded_at)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </SortBody>
              </Table>
            </PhoneCards>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

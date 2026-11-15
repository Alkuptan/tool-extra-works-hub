import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SCHEDULE_INDEX_LABELS, STATUS_LABELS } from "@/features/cases/labels";
import { canSeeFinance } from "@/features/finance/queries";
import { listAllPmOptions } from "@/features/project-managers/queries";
import { MonthlyBars, RankedBars } from "@/features/dashboard/components/charts";
import { DashboardFilters } from "@/features/dashboard/components/dashboard-filters";
import { getDashboard, getDashboardCases } from "@/features/dashboard/queries";
import {
  DASHBOARD_PAGE_SIZE,
  DASHBOARD_STATUSES,
  dashboardFiltersSchema,
  grossMargin,
  ratio,
  type DashboardMonth,
} from "@/features/dashboard/schema";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const STREAMS = [
  { key: "after_delivery", label: "After Delivery" },
  { key: "before_delivery", label: "Before Delivery" },
] as const;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const FINISHED = [
  { key: "ahead", label: "Ahead of schedule" },
  { key: "on_schedule", label: "On schedule" },
  { key: "behind", label: "Behind schedule" },
  { key: "no_date", label: "No finish date" },
] as const;

/** "98% of target EGP 2,630,000" — or a dash when there is no target. */
function againstTarget(actual: number | null, target: number | null): string {
  const share = ratio(actual, target);
  return share === null
    ? "No target entered"
    : `${formatPercent(share)} of target EGP ${formatEgp(target)}`;
}

const BREAKDOWNS = [
  { dim: "zone", title: "Invoice value by zone" },
  { dim: "product", title: "Invoice value by product" },
  { dim: "contractor", title: "Invoice value by contractor" },
  { dim: "pm", title: "Invoice value by PM" },
] as const;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin", "member");
  const raw = await searchParams;
  const filters = dashboardFiltersSchema.parse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, first(v) || undefined])),
  );
  const [data, table, pms, finance] = await Promise.all([
    getDashboard(filters),
    getDashboardCases(filters),
    listAllPmOptions(),
    canSeeFinance(),
  ]);

  /** The current address with one value changed (the case table restarts unless it is the page). */
  function hrefWith(key: string, value: string): string {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(raw)) {
      const one = first(v);
      if (one && k !== key && (k !== "page" || key === "page")) next.set(k, one);
    }
    next.set(key, value);
    return `/dashboard?${next.toString()}`;
  }
  const streamHref = (stream: string) => hrefWith("stream", stream);

  const bd = filters.stream === "before_delivery";
  const months = data.monthly;
  const series = (key: keyof DashboardMonth) =>
    months.map((x) => (x[key] === null ? null : Number(x[key])));
  const grossProfit = months.map((x) =>
    x.gp_revenue === null || x.cogs === null ? null : Number(x.gp_revenue) - Number(x.cogs),
  );
  // tiles that add up a period: the chosen year or month, or everything
  const span = filters.year
    ? filters.month
      ? `${MONTH_NAMES[filters.month - 1]} ${filters.year}`
      : `in ${filters.year}`
    : filters.month
      ? `every ${MONTH_NAMES[filters.month - 1]}`
      : "all years";
  // the money tiles always cover one year (this year when none is chosen)
  const periodName = filters.month
    ? `${MONTH_NAMES[filters.month - 1]} ${data.year}`
    : `${data.year}`;
  const now = data.period.current;
  const before = data.period.previous;
  const marginNow = grossMargin(now);
  const marginBefore = grossMargin(before);
  const successRate = ratio(data.quotes.paid, data.quotes.studied);
  const lastPage = Math.max(1, Math.ceil(table.total / DASHBOARD_PAGE_SIZE));
  const firstRow = table.total === 0 ? 0 : (filters.page - 1) * DASHBOARD_PAGE_SIZE + 1;
  const lastYear = Math.max(data.year, new Date().getFullYear());
  const years = Array.from({ length: lastYear - 2023 + 1 }, (_, i) => 2023 + i);
  const breakdown = (dim: string) =>
    data.breakdown
      .filter((b) => b.dim === dim)
      .map((b) => ({
        name: b.name,
        value: Number(b.value),
        detail: `${b.cases} cases; active EGP ${formatEgp(b.active)}`,
      }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Extra works at a glance. Amounts in EGP before VAT unless marked."
      />
      <div className="flex gap-2">
        {STREAMS.map((s) => (
          <Link
            key={s.key}
            href={streamHref(s.key)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm",
              filters.stream === s.key
                ? "bg-muted font-medium"
                : "text-muted-foreground hover:bg-muted/50",
            )}
          >
            {s.label}
          </Link>
        ))}
      </div>
      <DashboardFilters
        years={years}
        zones={data.options.zones}
        products={data.options.products}
        contractors={data.options.contractors}
        pms={pms}
        statuses={DASHBOARD_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Cases"
          value={data.cases.toLocaleString("en-GB")}
          hint={`${data.open_cases} open`}
        />
        <Stat label="Invoice value" value={`EGP ${formatEgp(data.invoice_value)}`} />
        <Stat
          label="Agreement value (incl. tax)"
          value={`EGP ${formatEgp(data.agreement_value)}`}
        />
        <Stat
          label="Active work volume"
          value={`EGP ${formatEgp(data.active_volume)}`}
          hint="left to do on open cases"
        />
        <Stat label="Units" value={data.units.toLocaleString("en-GB")} />
        <Stat
          label="Average quotation value"
          value={data.cases > 0 ? `EGP ${formatEgp(Number(data.invoice_value) / data.cases)}` : "—"}
          hint="invoice value per case"
        />
        <Stat
          label={`Overall success rate, ${span}`}
          value={formatPercent(successRate, 2)}
          hint={`${Math.round(Number(data.quotes.paid)).toLocaleString("en-GB")} paid of ${Math.round(Number(data.quotes.studied)).toLocaleString("en-GB")} studied quotes`}
        />
        <Stat
          label={`Newsletters sent, ${span}`}
          value={data.log_totals.newsletters.toLocaleString("en-GB")}
          hint={`${data.log_totals.appreciations} appreciations, ${data.log_totals.escalations} escalations`}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label={`Sales, ${periodName}`}
          value={`EGP ${formatEgp(now?.sales ?? 0)}`}
          hint={`${againstTarget(now?.sales ?? 0, now?.sales_target ?? null)}. Year before: EGP ${formatEgp(before?.sales ?? 0)}`}
        />
        {finance ? (
          <>
            <Stat
              label={`Revenue, ${periodName}`}
              value={now?.revenue == null ? "—" : `EGP ${formatEgp(now.revenue)}`}
              hint={`${againstTarget(now?.revenue ?? null, now?.revenue_target ?? null)}. Year before: ${before?.revenue == null ? "—" : `EGP ${formatEgp(before.revenue)}`}`}
            />
            <Stat
              label={`Gross profit margin, ${periodName} (both streams)`}
              value={formatPercent(marginNow)}
              hint={`Year before: ${formatPercent(marginBefore)}`}
            />
            <Stat
              label="Unrecognised revenue (incl. VAT)"
              value={now?.deferred == null ? "—" : `EGP ${formatEgp(now.deferred)}`}
              hint={`latest month end entered in ${periodName}`}
            />
          </>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>By status</CardTitle>
          </CardHeader>
          <CardContent>
            <RankedBars
              title=""
              money={false}
              rows={Object.entries(data.by_status)
                .map(([k, v]) => ({
                  name: STATUS_LABELS[k as keyof typeof STATUS_LABELS] ?? k,
                  value: v,
                }))
                .sort((a, b) => b.value - a.value)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{bd ? "Before Delivery status" : "Schedule (contractual)"}</CardTitle>
          </CardHeader>
          <CardContent>
            <RankedBars
              title=""
              money={false}
              rows={Object.entries(data.by_schedule)
                .map(([k, v]) => ({
                  name: SCHEDULE_INDEX_LABELS[k] ?? (k === "none" ? "Not measured" : k),
                  value: v,
                }))
                .sort((a, b) => b.value - a.value)}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Contractor status</CardTitle>
          </CardHeader>
          <CardContent>
            <RankedBars
              title=""
              money={false}
              rows={[
                { name: "Awarded", value: data.awarded },
                { name: "Not awarded", value: data.not_awarded },
              ]}
            />
            <p className="mt-3 text-xs text-muted-foreground">
              Works cases, without VOID and Cancelled. Awarded: agreements worth at least 10% of the
              invoice value.
            </p>
          </CardContent>
        </Card>
        {bd ? null : (
          <Card>
            <CardHeader>
              <CardTitle>Completed cases against schedule</CardTitle>
            </CardHeader>
            <CardContent>
              <RankedBars
                title=""
                money={false}
                rows={FINISHED.filter((f) => f.key !== "no_date" || data.finished.no_date).map(
                  (f) => ({ name: f.label, value: data.finished[f.key] ?? 0 }),
                )}
              />
              <p className="mt-3 text-xs text-muted-foreground">
                Actual finish against the contractual finish; within 14 days either way is on
                schedule.
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>By month, {data.year}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-8 lg:grid-cols-2">
          <MonthlyBars
            title="Sales against target"
            actual={series("sales")}
            target={series("sales_target")}
            actualLabel="Sales"
          />
          {finance ? (
            <>
              <MonthlyBars
                title="Revenue against target"
                actual={series("revenue")}
                target={series("revenue_target")}
                actualLabel="Revenue"
              />
              <MonthlyBars
                title="Deferred revenue (incl. VAT, month end)"
                actual={series("deferred")}
                actualLabel="Deferred"
              />
              <MonthlyBars
                title="Gross profit (both streams)"
                actual={grossProfit}
                target={series("gp_revenue")}
                actualLabel="Gross profit"
                targetLabel="Revenue"
              />
            </>
          ) : null}
          <MonthlyBars
            title="Updates sent"
            actual={series("updates")}
            money={false}
            actualLabel="Updates"
          />
          <MonthlyBars
            title="Appreciations and escalations"
            actual={series("appreciations")}
            target={series("escalations")}
            money={false}
            actualLabel="Appreciations"
            targetLabel="Escalations"
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {BREAKDOWNS.map((b) => (
          <Card key={b.dim}>
            <CardContent className="pt-6">
              <RankedBars title={b.title} rows={breakdown(b.dim)} />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Studied against paid, {data.year}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.products.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No studied / paid counts entered for this year.
            </p>
          ) : (
            <div className="grid gap-2 text-sm">
              {data.products.map((p) => {
                const studied = Number(p.studied);
                const paid = Number(p.paid);
                const ratio = studied > 0 ? paid / studied : 0;
                return (
                  <div
                    key={p.product}
                    className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-2"
                  >
                    <span className="truncate">{p.product}</span>
                    <div className="h-2 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{ width: `${Math.min(100, ratio * 100)}%` }}
                      />
                    </div>
                    <span className="tabular-nums">
                      {paid} of {studied} ({Math.round(ratio * 100)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Extra works status and key dates</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {table.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No cases match these filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quote #</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Assigned PM</TableHead>
                    <TableHead className="text-right">Value of invoice</TableHead>
                    <TableHead>Contractor</TableHead>
                    <TableHead>Invoice paid on</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">POC</TableHead>
                    <TableHead className="text-right">Planned</TableHead>
                    <TableHead>{bd ? "Delivery date" : "Contract finish"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Link href={`/cases/${r.id}`} className="underline underline-offset-2">
                          {r.quotation_id ?? r.case_ref ?? "—"}
                        </Link>
                      </TableCell>
                      <TableCell>{r.unit_code ?? "—"}</TableCell>
                      <TableCell>{r.product}</TableCell>
                      <TableCell>{r.pm}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(r.value)}
                      </TableCell>
                      <TableCell>{r.contractor}</TableCell>
                      <TableCell>{formatDate(r.paid_on)}</TableCell>
                      <TableCell>
                        {STATUS_LABELS[r.status as keyof typeof STATUS_LABELS] ?? r.status}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPercent(r.poc)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatPercent(r.planned)}
                      </TableCell>
                      <TableCell>{formatDate(r.finish)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {firstRow.toLocaleString("en-GB")}–
              {Math.min(table.total, filters.page * DASHBOARD_PAGE_SIZE).toLocaleString("en-GB")} of{" "}
              {table.total.toLocaleString("en-GB")} cases, largest invoice first
            </span>
            <span className="flex gap-2">
              {filters.page > 1 ? (
                <Link
                  href={hrefWith("page", String(filters.page - 1))}
                  className="rounded-lg border px-3 py-1.5 hover:bg-muted/50"
                >
                  Previous
                </Link>
              ) : null}
              {filters.page < lastPage ? (
                <Link
                  href={hrefWith("page", String(filters.page + 1))}
                  className="rounded-lg border px-3 py-1.5 hover:bg-muted/50"
                >
                  Next
                </Link>
              ) : null}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

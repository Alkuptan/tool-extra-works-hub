import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatEgp } from "@/lib/format";
import { SCHEDULE_INDEX_LABELS, STATUS_LABELS } from "@/features/cases/labels";
import { canSeeFinance } from "@/features/finance/queries";
import { listAllPmOptions } from "@/features/project-managers/queries";
import { MonthlyBars, RankedBars } from "@/features/dashboard/components/charts";
import { DashboardFilters } from "@/features/dashboard/components/dashboard-filters";
import { getDashboard } from "@/features/dashboard/queries";
import { dashboardFiltersSchema, type DashboardMonth } from "@/features/dashboard/schema";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const STREAMS = [
  { key: "after_delivery", label: "After Delivery" },
  { key: "before_delivery", label: "Before Delivery" },
] as const;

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
  const [data, pms, finance] = await Promise.all([
    getDashboard(filters),
    listAllPmOptions(),
    canSeeFinance(),
  ]);

  function streamHref(stream: string): string {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(raw)) {
      const one = first(v);
      if (one && k !== "stream") next.set(k, one);
    }
    next.set("stream", stream);
    return `/dashboard?${next.toString()}`;
  }

  const bd = filters.stream === "before_delivery";
  const months = data.monthly;
  const series = (key: keyof DashboardMonth) =>
    months.map((x) => (x[key] === null ? null : Number(x[key])));
  const grossProfit = months.map((x) =>
    x.gp_revenue === null || x.cogs === null ? null : Number(x.gp_revenue) - Number(x.cogs),
  );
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
    </div>
  );
}

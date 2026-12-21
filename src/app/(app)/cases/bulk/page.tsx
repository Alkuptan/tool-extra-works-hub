import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate, formatPercent } from "@/lib/format";
import { BulkGrid, type BulkRow } from "@/features/cases/components/bulk-grid";
import { DurationList } from "@/features/cases/components/duration-list";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { STATUS_LABELS, STREAM_LABELS } from "@/features/cases/labels";
import { listCaseContractors, listCases } from "@/features/cases/queries";
import { BULK_PAGE_SIZE, LIST_STATUSES, caseFiltersSchema } from "@/features/cases/schema";
import { listActivePmOptions, listPmsWithOpenCases } from "@/features/project-managers/queries";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function Choice({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "true" : undefined}
      className={cn(
        "rounded-lg border px-3 py-1.5 text-sm",
        on ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
      )}
    >
      {children}
    </Link>
  );
}

/** All cases as a sheet, for an admin: the same list and filters, with cells to type in. */
export default async function BulkEditPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin");
  const raw = await searchParams;
  const picked: Record<string, unknown> = {};
  for (const key of [
    "q",
    "stream",
    "status",
    "pm",
    "from",
    "to",
    "sched",
    "contractor",
    // carried over from the cases list (plan 066)
    "zone",
    "sort",
    "dir",
    "page",
  ] as const) {
    const one = caseFiltersSchema.shape[key].safeParse(first(raw[key]));
    if (one.success && one.data !== undefined && one.data !== "") picked[key] = one.data;
  }
  const filters = caseFiltersSchema.parse(picked);

  const [{ rows, total }, filterPms, pms, contractors] = await Promise.all([
    listCases(filters, BULK_PAGE_SIZE),
    listPmsWithOpenCases(filters.pm),
    listActivePmOptions(),
    listCaseContractors(),
  ]);
  const page = filters.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / BULK_PAGE_SIZE));

  function href(change: Record<string, string | undefined>, base = "/cases/bulk"): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      const one = first(value);
      if (one && key !== "page") params.set(key, one);
    }
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    return query ? `${base}?${query}` : base;
  }

  const text = (value: string | number | null | undefined) =>
    value === null || value === undefined ? "" : String(value);
  const gridRows: BulkRow[] = rows.map((c) => ({
    id: c.id!,
    unit: c.unit_code ?? "",
    quotation: text(c.quotation_id),
    pmNames: c.pm_names ?? "",
    progress: formatPercent(c.poc_current),
    maxContractual: formatDate(c.max_contractual),
    values: {
      stream: text(c.stream),
      invoice_paid_on: text(c.invoice_paid_on),
      amount_before_vat_egp: text(c.amount_before_vat_egp),
      scope_of_work: text(c.scope_of_work),
      status: text(c.status),
      contractual_duration_days: text(c.contractual_duration_days),
      duration_days: text(c.duration_days),
    },
  }));

  return (
    <div className="space-y-4 pb-10">
      <PageHeader
        title="Edit cases in bulk"
        description="Type into the cells, tick rows to give them to a PM or to set their contractual days, add cases as rows. Nothing is saved until you press Save."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} cases</Badge>
        <DurationList />
        <Button asChild size="sm" variant="outline">
          <Link href={href({}, "/cases")}>Back to All cases</Link>
        </Button>
      </PageHeader>
      <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Stream">
        <Choice href={href({ stream: undefined })} on={!filters.stream}>
          Both streams
        </Choice>
        {(["after_delivery", "before_delivery"] as const).map((stream) => (
          <Choice key={stream} href={href({ stream })} on={filters.stream === stream}>
            {STREAM_LABELS[stream]}
          </Choice>
        ))}
        <span className="mx-1 w-px self-stretch bg-border" />
        <Choice href={href({ status: undefined })} on={!filters.status}>
          Every status
        </Choice>
        {LIST_STATUSES.map((status) => (
          <Choice key={status} href={href({ status })} on={filters.status === status}>
            {STATUS_LABELS[status]}
          </Choice>
        ))}
      </div>
      <CaseFilters pms={filterPms} contractors={contractors} withSchedule />
      {/* A new page or filter starts a fresh sheet: unsaved typing does not carry over. */}
      <BulkGrid key={JSON.stringify(filters)} rows={gridRows} pms={pms} />
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page {page} of {pages} · {BULK_PAGE_SIZE} cases a page · save before changing page or
          filter
        </p>
        <div className="flex gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href({ page: page > 2 ? String(page - 1) : undefined })}>Previous</Link>
            </Button>
          ) : null}
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href({ page: String(page + 1) })}>Next</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

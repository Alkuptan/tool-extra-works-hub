import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { SortHead } from "@/features/cases/components/sort-head";
import { StatusBadge } from "@/features/cases/components/status-badge";
import {
  FEE_TYPE_LABELS,
  RECORD_CLASS_LABELS,
  SCHEDULE_INDEX_LABELS,
  STREAM_LABELS,
} from "@/features/cases/labels";
import { listCases } from "@/features/cases/queries";
import { PAGE_SIZE, caseFiltersSchema, type SortKey } from "@/features/cases/schema";
import { listAllPmOptions } from "@/features/project-managers/queries";

type SearchParams = Record<string, string | string[] | undefined>;

// Pixel widths, in column order: Case, Unit, Client, Scope, Status, Schedule,
// PM, Value, Progress, Delayed days, Max planned, Max contractual, Backlog,
// Invoiced. Sized for the longest usual value of each (e.g. "Behind schedule",
// "27 Sept 2026", "12,345,678").
const COLUMN_WIDTHS = [128, 120, 180, 180, 120, 144, 160, 112, 88, 104, 120, 132, 112, 116];
const TOTAL_WIDTH = COLUMN_WIDTHS.reduce((sum, width) => sum + width, 0);

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // PMs have their own list; the register is for admins and viewers.
  await requireRolePage("admin", "member");
  const raw = await searchParams;

  // Each filter is validated on its own, so one bad value never drops the rest.
  const picked: Record<string, unknown> = {};
  for (const key of [
    "q",
    "system",
    "stream",
    "category",
    "status",
    "pm",
    "from",
    "to",
    "sched",
    "sort",
    "dir",
    "page",
  ] as const) {
    const one = caseFiltersSchema.shape[key].safeParse(first(raw[key]));
    if (one.success && one.data !== undefined && one.data !== "") picked[key] = one.data;
  }
  // Record class defaults to Active: 7,000+ historic invoices would bury the
  // live work. "all" lifts the default.
  const klassRaw = first(raw.klass);
  if (klassRaw !== "all") {
    const klass = caseFiltersSchema.shape.klass.safeParse(klassRaw);
    picked.klass = klass.success && klass.data ? klass.data : "active";
  }
  const filters = caseFiltersSchema.parse(picked);

  const [{ rows, total }, pms] = await Promise.all([listCases(filters), listAllPmOptions()]);
  const page = filters.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function href(change: Record<string, string | undefined>): string {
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
    return query ? `/cases?${query}` : "/cases";
  }
  const pageHref = (target: number) => href({ page: target > 1 ? String(target) : undefined });

  // Clicking a heading sorts by it; clicking the sorted heading flips the direction.
  const activeSort: SortKey = filters.sort ?? "invoice_date";
  const activeDir = filters.dir ?? (filters.sort ? "asc" : "desc");
  function sortProps(col: SortKey) {
    const on = activeSort === col;
    const flipped = activeDir === "asc" ? "desc" : "asc";
    const dir = on ? flipped : col === "delayed_days" ? "desc" : "asc";
    return {
      href: href({ sort: col, dir, page: undefined }),
      sorted: on ? activeDir : null,
    } as const;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="All cases"
        description="One case is one paid extra-works invoice. Amounts are in EGP before VAT."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} cases</Badge>
      </PageHeader>
      <CaseFilters pms={pms} />
      {/* Fixed column widths: the layout no longer jumps with each page's data.
          Long text is cut with "…" and shown whole on hover; the case column
          stays in view while the table scrolls sideways. */}
      <Table className="table-fixed" style={{ minWidth: `${TOTAL_WIDTH}px` }}>
        <colgroup>
          {COLUMN_WIDTHS.map((width, index) => (
            <col key={index} style={{ width: `${width}px` }} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead className="sticky left-0 z-10 bg-background">Case</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Scope</TableHead>
            <SortHead label="Status" {...sortProps("status")} />
            <SortHead label="Schedule" {...sortProps("contractual_index")} />
            <TableHead>PM</TableHead>
            <TableHead className="text-right">Value</TableHead>
            <TableHead className="text-right">Progress</TableHead>
            <SortHead label="Delayed days" {...sortProps("delayed_days")} right />
            <SortHead label="Max planned" {...sortProps("max_planned")} />
            <SortHead label="Max contractual" {...sortProps("max_contractual")} />
            <TableHead className="text-right">Backlog</TableHead>
            <SortHead label="Invoiced" {...sortProps("invoice_date")} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={14} className="h-24 text-center text-muted-foreground">
                No cases match these filters.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="sticky left-0 z-10 bg-background">
                  <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                    {c.case_ref}
                  </Link>
                  <div className="truncate text-xs text-muted-foreground">
                    {c.category === "fees"
                      ? `Fees · ${c.fee_type ? FEE_TYPE_LABELS[c.fee_type] : ""}`
                      : c.stream
                        ? STREAM_LABELS[c.stream]
                        : "No stream"}
                    {c.record_class && c.record_class !== "active"
                      ? ` · ${RECORD_CLASS_LABELS[c.record_class]}`
                      : ""}
                  </div>
                </TableCell>
                <TableCell className="truncate" title={c.unit_code ?? ""}>
                  {c.unit_code ?? "—"}
                </TableCell>
                <TableCell className="truncate" title={c.client_name ?? ""}>
                  {c.client_name ?? "—"}
                </TableCell>
                <TableCell className="truncate" title={c.scope_of_work ?? c.service ?? ""}>
                  {c.scope_of_work ?? c.service ?? "—"}
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.status} />
                  {c.value_changed_flag ? (
                    <div
                      className="truncate text-xs text-destructive"
                      title="value changed in import"
                    >
                      value changed in import
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="truncate">
                  {c.contractual_index
                    ? (SCHEDULE_INDEX_LABELS[c.contractual_index] ?? c.contractual_index)
                    : "—"}
                </TableCell>
                <TableCell className="truncate" title={c.pm_names ?? ""}>
                  {c.pm_names ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(c.amount_before_vat_egp)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.category === "fees" ? "—" : formatPercent(c.poc_current)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.delayed_days === null ? "—" : Math.round(c.delayed_days)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(c.max_planned)}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(c.max_contractual)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(c.backlog_egp)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(c.invoice_date)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page {page} of {pages}
        </p>
        <div className="flex gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(page - 1)}>Previous</Link>
            </Button>
          ) : null}
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(page + 1)}>Next</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

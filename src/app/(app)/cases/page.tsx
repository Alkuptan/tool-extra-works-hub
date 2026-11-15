import Link from "next/link";
import { cookies } from "next/headers";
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
import { cn } from "@/lib/utils";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import {
  COLUMNS_COOKIE,
  columnByKey,
  parseColumns,
  type CaseColumnKey,
} from "@/features/cases/columns";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { ColumnChooser } from "@/features/cases/components/column-chooser";
import { canCreateCase } from "@/features/cases/permissions";
import { SortHead } from "@/features/cases/components/sort-head";
import { ScheduleBadge, StatusBadge } from "@/features/cases/components/status-badge";
import { STATUS_LABELS, STREAM_LABELS } from "@/features/cases/labels";
import { listCases, type CaseListRow } from "@/features/cases/queries";
import { LIST_STATUSES, PAGE_SIZE, caseFiltersSchema, type SortKey } from "@/features/cases/schema";
import { listPmsWithOpenCases } from "@/features/project-managers/queries";

type SearchParams = Record<string, string | string[] | undefined>;

/** What one column shows for one case. Text that may be long is cut and shown whole on hover. */
function cell(key: CaseColumnKey, c: CaseListRow): { text: React.ReactNode; title?: string } {
  switch (key) {
    case "unit":
      return { text: c.unit_code ?? "—", title: c.unit_code ?? "" };
    case "stream":
      return { text: c.stream ? STREAM_LABELS[c.stream] : "—" };
    case "quotation":
      return { text: c.quotation_id ?? "—" };
    case "paid_on":
      return { text: formatDate(c.invoice_paid_on) };
    case "amount":
      return { text: formatEgp(c.amount_before_vat_egp) };
    case "scope":
      return {
        text: c.scope_of_work ?? c.service ?? "—",
        title: c.scope_of_work ?? c.service ?? "",
      };
    case "status":
      return {
        text: (
          <>
            <StatusBadge status={c.status} schedule={c.schedule_status} />
            {c.value_changed_flag ? (
              <div className="truncate text-xs text-destructive" title="value changed in import">
                value changed in import
              </div>
            ) : null}
          </>
        ),
      };
    case "pm":
      return { text: c.pm_names ?? "—", title: c.pm_names ?? "" };
    case "contractor":
      return { text: c.contractor ?? "—", title: c.contractor ?? "" };
    case "progress":
      return { text: formatPercent(c.poc_current) };
    case "max_contractual":
      return { text: formatDate(c.max_contractual) };
    case "case_ref":
      return { text: c.case_ref ?? "—" };
    case "client":
      return { text: c.client_name ?? "—", title: c.client_name ?? "" };
    case "zone":
      return { text: c.zone ?? c.sector ?? "—", title: c.zone ?? c.sector ?? "" };
    case "schedule":
      return { text: <ScheduleBadge schedule={c.schedule_status} /> };
    case "delayed_days":
      return { text: c.delayed_days === null ? "—" : Math.round(c.delayed_days) };
    case "max_planned":
      return { text: formatDate(c.max_planned) };
    case "backlog":
      return { text: formatEgp(c.backlog_egp) };
    case "invoice_date":
      return { text: formatDate(c.invoice_date) };
  }
}

/** A row of filter buttons: the chosen one is filled. */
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

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // PMs have their own list; the register is for admins and viewers.
  const user = await requireRolePage("admin", "member");
  const raw = await searchParams;

  // Each filter is validated on its own, so one bad value never drops the rest.
  const picked: Record<string, unknown> = {};
  for (const key of [
    "q",
    "stream",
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
  const filters = caseFiltersSchema.parse(picked);

  const [{ rows, total }, pms, cookieStore] = await Promise.all([
    listCases(filters),
    listPmsWithOpenCases(filters.pm),
    cookies(),
  ]);
  // The standard columns, or this person's own choice (kept in their browser).
  const columnKeys = parseColumns(cookieStore.get(COLUMNS_COOKIE)?.value);
  const columns = columnKeys.map(columnByKey);
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0);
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
        description="Works cases, one per paid extra-works invoice. Amounts are in EGP before VAT."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} cases</Badge>
        <ColumnChooser current={columnKeys} />
        {canCreateCase(user) ? (
          <Button asChild size="sm">
            <Link href="/cases/new">Add a case</Link>
          </Button>
        ) : null}
      </PageHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Stream">
        <Choice href={href({ stream: undefined })} on={!filters.stream}>
          Both streams
        </Choice>
        {(["after_delivery", "before_delivery"] as const).map((stream) => (
          <Choice key={stream} href={href({ stream })} on={filters.stream === stream}>
            {STREAM_LABELS[stream]}
          </Choice>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
        <Choice href={href({ status: undefined })} on={!filters.status}>
          Every status
        </Choice>
        {LIST_STATUSES.map((status) => (
          <Choice key={status} href={href({ status })} on={filters.status === status}>
            {STATUS_LABELS[status]}
          </Choice>
        ))}
      </div>
      <CaseFilters pms={pms} />
      {/* Fixed column widths: the layout does not jump with each page's data.
          The first column opens the case and stays in view while the table
          scrolls sideways. */}
      <Table className="table-fixed" style={{ minWidth: `${totalWidth}px` }}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: `${column.width}px` }} />
          ))}
        </colgroup>
        <TableHeader>
          <TableRow>
            {columns.map((column, index) =>
              column.sort ? (
                <SortHead
                  key={column.key}
                  label={column.label}
                  {...sortProps(column.sort)}
                  right={column.right}
                  sticky={index === 0}
                />
              ) : (
                <TableHead
                  key={column.key}
                  className={cn(
                    column.right && "text-right",
                    index === 0 && "sticky left-0 z-10 bg-background",
                  )}
                >
                  {column.label}
                </TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                No cases match these filters.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((c) => (
              <TableRow key={c.id}>
                {columns.map((column, index) => {
                  const { text, title } = cell(column.key as CaseColumnKey, c);
                  return (
                    <TableCell
                      key={column.key}
                      title={title}
                      className={cn(
                        "truncate",
                        column.right && "text-right tabular-nums",
                        index === 0 && "sticky left-0 z-10 bg-background",
                      )}
                    >
                      {index === 0 ? (
                        <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                          {text}
                        </Link>
                      ) : (
                        text
                      )}
                    </TableCell>
                  );
                })}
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

import Link from "next/link";
import { cookies } from "next/headers";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  COLUMNS_COOKIE,
  columnByKey,
  parseColumns,
  type CaseColumnKey,
} from "@/features/cases/columns";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { caseCell } from "@/features/cases/components/case-cell";
import { ColumnChooser } from "@/features/cases/components/column-chooser";
import { PmAssign } from "@/features/cases/components/pm-assign";
import { LegacyRule, LegacyTag } from "@/features/cases/components/legacy";
import { canCreateCase } from "@/features/cases/permissions";
import { SortHead } from "@/features/cases/components/sort-head";
import { STATUS_LABELS, STREAM_LABELS, isPmLocked } from "@/features/cases/labels";
import { getLegacyRule, listCases } from "@/features/cases/queries";
import { LIST_STATUSES, PAGE_SIZE, caseFiltersSchema, type SortKey } from "@/features/cases/schema";
import { listActivePmOptions, listPmsWithOpenCases } from "@/features/project-managers/queries";

type SearchParams = Record<string, string | string[] | undefined>;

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
    "legacy",
    "sort",
    "dir",
    "page",
  ] as const) {
    const one = caseFiltersSchema.shape[key].safeParse(first(raw[key]));
    if (one.success && one.data !== undefined && one.data !== "") picked[key] = one.data;
  }
  const filters = caseFiltersSchema.parse(picked);

  const admin = canCreateCase(user);
  const [{ rows, total }, pms, cookieStore, legacyRule, assignable] = await Promise.all([
    listCases(filters),
    listPmsWithOpenCases(filters.pm),
    cookies(),
    getLegacyRule(),
    // the PM column is clickable for an admin: assign, share or unassign
    admin ? listActivePmOptions() : Promise.resolve([]),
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
        {admin ? (
          <>
            <LegacyRule
              finishedBefore={legacyRule.finishedBefore}
              paidBefore={legacyRule.paidBefore}
            />
            <Button asChild size="sm" variant="outline">
              <Link href={href({}).replace("/cases", "/cases/bulk")}>Edit in bulk</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/cases/new">Add a case</Link>
            </Button>
          </>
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
      {/* The list scrolls inside its own frame under a heading row that stays
          put; fixed column widths keep the layout from jumping with each
          page's data. The first column opens the case and stays in view while
          the table scrolls sideways. */}
      <ScrollTable minWidth={totalWidth}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: `${column.width}px` }} />
          ))}
        </colgroup>
        <TableHeader className={STICKY_HEAD}>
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
                    index === 0 && "sticky left-0 z-30 bg-background",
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
                  const { text, title } = caseCell(column.key as CaseColumnKey, c);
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
                        <>
                          <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                            {text}
                          </Link>
                          {c.is_legacy ? <LegacyTag className="ml-1.5" /> : null}
                        </>
                      ) : column.key === "pm" && admin ? (
                        <PmAssign
                          caseId={c.id!}
                          label={c.unit_code ?? c.case_ref ?? "this case"}
                          pmNames={c.pm_names}
                          pms={assignable}
                          locked={isPmLocked(c.status!, c.poc_current)}
                        />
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
      </ScrollTable>
      <div className="flex items-center justify-between pb-10">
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

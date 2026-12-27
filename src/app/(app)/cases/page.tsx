import { Suspense } from "react";
import { listMonthTargetsOfCases } from "@/features/targets/queries";
import {
  PmBadges,
  PmDueEmails,
  PmTotalsRow,
  PmTotalsRowWaiting,
} from "@/features/cases/components/pm-totals";
import { currentMonthInCairo } from "@/features/targets/schema";
import { listEmailStatus } from "@/features/client-emails/queries";
import Link from "@/components/link";
import { cookies } from "next/headers";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { RememberList } from "@/components/list-memory";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { Enlarge } from "@/components/enlarge";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  COLUMNS_COOKIE,
  columnByKey,
  parseColumns,
  placeEntry,
  splitForWork,
} from "@/features/cases/columns";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { CaseRow, type CaseRowView } from "@/features/cases/components/case-row";
import {
  CasesGrowth,
  GrowMarker,
  MoreCaseRows,
  ShownCount,
} from "@/features/cases/components/more-cases";
import { ColumnChooser } from "@/features/cases/components/column-chooser";
import { ExportCases } from "@/features/cases/components/export-cases";
import { LegacyRule } from "@/features/cases/components/legacy";
import { canAssign, canCreateCase } from "@/features/cases/permissions";
import { SortHead } from "@/features/cases/components/sort-head";
import { STATUS_LABELS, STREAM_LABELS } from "@/features/cases/labels";
import { getCasesListFrame } from "@/features/cases/list-frame";
import {
  listCases,
  listMonthProgress,
  caseSource,
  getMyOpenTotals,
} from "@/features/cases/queries";
import {
  LATE_SCHEDULES,
  LIST_FIRST,
  LIST_MOST,
  LIST_STATUSES,
  caseFiltersSchema,
  type SortKey,
} from "@/features/cases/schema";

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

/** Saturday that starts the current week, as YYYY-MM-DD (Cairo). */
function currentWeekStart(): string {
  const cairo = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const sinceSaturday = (cairo.getDay() + 1) % 7;
  cairo.setDate(cairo.getDate() - sinceSaturday);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${cairo.getFullYear()}-${pad(cairo.getMonth() + 1)}-${pad(cairo.getDate())}`;
}

/**
 * Headings whose first click starts at the top end: the most delayed days,
 * the latest paid date (today, then yesterday: plan 073). The next clicks go
 * on as for any column: empty first, then the other way round.
 */
const LARGEST_FIRST = new Set<SortKey>(["delayed_days", "invoice_paid_on", "actual_finish"]);

/** How many "emails to send" lines the page lists before pointing to Due actions. */
const DUE_EMAILS_SHOWN = 10;

/** The widths of a project manager's three figures of the month (the box is a column: plan 070). */
const WORK_WIDTHS = [150, 150, 150];

/** The schedule buttons: the two late ones first, each on its own (plan 049). */
const SCHEDULE_CHOICES: [string, string][] = [
  ["behind", "Behind schedule"],
  ["delayed", "Delayed"],
  ["on_schedule", "On schedule"],
  ["ahead", "Ahead of schedule"],
  ["not_due", "Not due"],
  ["on_track", "On track"],
  ["at_risk", "At risk for handover"],
];

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Everyone signed in: admins and viewers get the whole register, a PM gets
  // the same list and filters over their own cases (RLS decides which).
  const user = await requireSessionPage();
  const isPm = user.role === "project_manager";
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
    "contractor",
    "zone",
    "legacy",
    "sort",
    "dir",
    "page",
  ] as const) {
    const one = caseFiltersSchema.shape[key].safeParse(first(raw[key]));
    if (one.success && one.data !== undefined && one.data !== "") picked[key] = one.data;
  }
  // A project manager's list opens on the open cases: the ones to work on.
  // "Every status" (status=all) brings the finished ones back.
  const everyStatus = first(raw.status) === "all";
  if (isPm && !picked.status && !everyStatus) picked.status = "open";
  // A list of late cases opens on the most delayed first, until a heading is clicked.
  const late =
    picked.sched === "late" || (LATE_SCHEDULES as readonly unknown[]).includes(picked.sched);
  if (late && !picked.sort) {
    picked.sort = "delayed_days";
    picked.dir = "desc";
  }
  const filters = caseFiltersSchema.parse({ ...picked, page: undefined });
  // The list grows as the person scrolls, in the browser (plan 048). `show`
  // is the length the address remembers: a save, a reload or a return to the
  // list brings it back that long.
  const askedShow = Number.parseInt(first(raw.show) ?? "", 10);
  const show = Math.min(
    LIST_MOST,
    Math.max(LIST_FIRST, Number.isFinite(askedShow) ? askedShow : LIST_FIRST),
  );

  const admin = canCreateCase(user);
  // A project manager works from this list (it was a page of its own, My
  // cases). The totals over every open case of theirs and the emails due are
  // the slowest reads and are not needed to show the rows: they are started
  // here and arrive after the rows, each in its own place (plan 043).
  const weekStart = currentWeekStart();
  const month = currentMonthInCairo();
  // asked once for the rows and the totals: saved figures, or the live
  // calculation when too many cases wait (plan 054)
  const source = caseSource();
  // Each drawing of the list gives its late parts (the PM's totals, badges and
  // emails box) new boundaries: drawn again after a save, the rows are not
  // held back for them. Held back, the new rows were sometimes never shown
  // (plan 058, DECISIONS 0071).
  const drawn = crypto.randomUUID();
  const totals = isPm ? getMyOpenTotals(weekStart, month, source) : null;
  const dueEmails = isPm ? listEmailStatus({ state: "due" }) : null;

  const [
    // what stands around the rows, in ONE read (`cases_list_frame`, plan 061):
    // the person's scope (a team leader's list is the team's, 0044), the PM
    // and contractor filters, the PMs a case can be given to (the PM column is
    // clickable for an admin, and for a team leader among their own team),
    // the legacy dates and the zones' teams
    { scope, zoneTeams, pms, assignable, legacyRule, contractors, zones },
    { rows, total, progress, targetByCase },
    cookieStore,
  ] = await Promise.all([
    getCasesListFrame({ pms: admin || isPm, keepPm: filters.pm }),
    // the month's progress and target of the rows shown follow the list in
    // the same wait as the other reads, not after all of them
    listCases(filters, show, { source }).then(async (list) => {
      const ids = list.rows.map((c) => c.id!);
      const [progress, targetByCase] = await Promise.all([
        isPm ? listMonthProgress(ids) : Promise.resolve(new Map<string, never>()),
        isPm ? listMonthTargetsOfCases(month, ids) : Promise.resolve(new Map<string, never>()),
      ]);
      return { ...list, progress, targetByCase };
    }),
    cookies(),
  ]);
  const assigns = canAssign(user, scope.leads);
  const mayGiveTo = admin
    ? assignable
    : assigns
      ? assignable.filter((pm) => scope.pmIds.includes(pm.id))
      : [];
  // The standard columns, or this person's own choice (kept in their browser).
  // Whoever records progress also has the box it is typed in, where they put it.
  const columnKeys = placeEntry(
    parseColumns(cookieStore.get(COLUMNS_COOKIE)?.value),
    isPm || admin,
  );
  const columns = columnKeys.map(columnByKey);
  const workWidths = isPm ? WORK_WIDTHS : [];
  // a PM's three figures stand at the end, before the box while it is last
  const split = isPm ? splitForWork(columnKeys) : { before: columnKeys, after: [] };
  const beforeWork = split.before.map(columnByKey);
  const afterWork = split.after.map(columnByKey);
  const totalWidth =
    columns.reduce((sum, c) => sum + c.width, 0) + workWidths.reduce((sum, w) => sum + w, 0);
  // what each row is drawn with, here and for the rows added on scroll
  const view: CaseRowView = {
    columnKeys,
    admin,
    isPm,
    weekStart,
    assigns,
    assignable: mayGiveTo,
    zoneTeams,
  };
  const heading = (column: (typeof columns)[number], first: boolean) =>
    column.sort ? (
      <SortHead
        key={column.key}
        label={column.label}
        {...sortProps(column.sort)}
        right={column.right}
        sticky={first}
      />
    ) : (
      <TableHead
        key={column.key}
        className={cn(column.right && "text-right", first && "sticky left-0 z-30 bg-background")}
      >
        {column.label}
      </TableHead>
    );
  // the filters as the address carries them, for the export
  const exportFilters: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") exportFilters[key] = String(value);
  }

  function href(change: Record<string, string | undefined>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      const one = first(value);
      if (one && key !== "page" && key !== "show") params.set(key, one);
    }
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    return query ? `/cases?${query}` : "/cases";
  }

  // Clicking a heading sorts by it; a second click turns it round; a third
  // puts the cases with nothing in that column on top (plan 065).
  const activeSort: SortKey = filters.sort ?? "invoice_date";
  const activeDir = filters.dir ?? (filters.sort ? "asc" : "desc");
  const NEXT = { asc: "desc", desc: "blank", blank: "asc" } as const;
  function sortProps(col: SortKey) {
    const on = activeSort === col;
    const dir = on ? NEXT[activeDir] : LARGEST_FIRST.has(col) ? "desc" : "asc";
    return {
      href: href({ sort: col, dir }),
      sorted: on ? activeDir : null,
    } as const;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isPm ? (scope.leads ? "My team's cases" : "My cases") : "All cases"}
        description={
          isPm
            ? scope.leads
              ? "Your cases, your team's, and the open cases of your team's zones that nobody holds yet. Type the current total progress of a case; the increment is worked out for you. Amounts are in EGP before VAT."
              : scope.teamIds.length > 0
                ? "Your cases, and the open cases of your team's zones that nobody holds yet: work on them until your team leader gives them to someone. Type the current total progress of each one; the increment is worked out for you. Amounts are in EGP before VAT."
                : "Your cases. Type the current total progress of each one; the increment is worked out for you. Amounts are in EGP before VAT."
            : "Works cases, one per paid extra-works invoice. Amounts are in EGP before VAT."
        }
      >
        {totals ? (
          <Suspense key={drawn} fallback={null}>
            <PmBadges totals={totals} />
          </Suspense>
        ) : null}
        <Badge variant="secondary">{total.toLocaleString("en-GB")} cases</Badge>
        <ColumnChooser current={columnKeys} />
        <ExportCases filters={exportFilters} total={total} />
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
      {dueEmails ? (
        <Suspense key={drawn} fallback={null}>
          <PmDueEmails emails={dueEmails} shown={DUE_EMAILS_SHOWN} />
        </Suspense>
      ) : null}
      <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Stream">
        <Choice href={href({ stream: undefined })} on={!filters.stream}>
          Both streams
        </Choice>
        {(["after_delivery", "before_delivery"] as const).map((stream) => (
          <Choice key={stream} href={href({ stream })} on={filters.stream === stream}>
            {STREAM_LABELS[stream]}
          </Choice>
        ))}
      </div>
      <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Status">
        {isPm ? (
          <Choice href={href({ status: undefined })} on={filters.status === "open"}>
            Open
          </Choice>
        ) : null}
        <Choice href={href({ status: isPm ? "all" : undefined })} on={!filters.status}>
          Every status
        </Choice>
        {LIST_STATUSES.map((status) => (
          <Choice key={status} href={href({ status })} on={filters.status === status}>
            {STATUS_LABELS[status]}
          </Choice>
        ))}
      </div>
      <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Schedule">
        <Choice
          href={href({ sched: undefined, sort: undefined, dir: undefined })}
          on={!filters.sched}
        >
          Every schedule
        </Choice>
        {SCHEDULE_CHOICES.map(([key, label]) => (
          <Choice
            key={key}
            href={href({ sched: key, sort: undefined, dir: undefined })}
            on={filters.sched === key}
          >
            {label}
          </Choice>
        ))}
      </div>
      <CaseFilters pms={pms} contractors={contractors} zones={zones} opensOnOpen={isPm} />
      {/* the list is remembered as it is left: coming back from a case, or
          from the menu, opens it the same (plan 050) */}
      <RememberList name="cases" />
      {Object.keys(exportFilters).length > 0 ? (
        <p className="text-sm">
          <Link href="/cases" className="underline underline-offset-4">
            Clear every filter
          </Link>
        </p>
      ) : null}
      {/* The list scrolls inside its own frame under a heading row that stays
          put; fixed column widths keep the layout from jumping with each
          page's data. The first column opens the case and stays in view while
          the table scrolls sideways. */}
      {/* Enlarge lays the list over the whole screen, with the same boxes to
          type in (plan 049). */}
      <Enlarge title={isPm ? (scope.leads ? "My team's cases" : "My cases") : "All cases"}>
        {/* The key: other filters or another sort are another list, from its
          top. A list read again longer (after a save) is the same list: it
          stays where the person is and drops its added rows by itself. */}
        <CasesGrowth
          key={JSON.stringify(exportFilters)}
          firstIds={rows.map((c) => c.id!)}
          total={total}
          filters={exportFilters}
        >
          <ScrollTable minWidth={totalWidth} footer={<GrowMarker />} cards>
            <colgroup>
              {beforeWork.map((column) => (
                <col key={column.key} style={{ width: `${column.width}px` }} />
              ))}
              {workWidths.map((w, i) => (
                <col key={i} style={{ width: `${w}px` }} />
              ))}
              {afterWork.map((column) => (
                <col key={column.key} style={{ width: `${column.width}px` }} />
              ))}
            </colgroup>
            <TableHeader className={STICKY_HEAD}>
              <TableRow>
                {beforeWork.map((column, index) => heading(column, index === 0))}
                {isPm ? (
                  <>
                    <TableHead className="text-right">Last progress</TableHead>
                    <TableHead className="text-right">Target this month</TableHead>
                    <TableHead className="text-right">Achieved this month</TableHead>
                  </>
                ) : null}
                {afterWork.map((column) => heading(column, false))}
              </TableRow>
              {/* A project manager's totals: every open case, whatever is filtered. */}
              {totals ? (
                <Suspense
                  key={drawn}
                  fallback={<PmTotalsRowWaiting span={columns.length + WORK_WIDTHS.length} />}
                >
                  <PmTotalsRow
                    totals={totals}
                    columns={columns.map((c) => ({ key: c.key, right: c.right }))}
                  />
                </Suspense>
              ) : null}
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + workWidths.length}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {isPm &&
                    total === 0 &&
                    filters.status === "open" &&
                    !filters.q &&
                    !filters.stream &&
                    !filters.sched &&
                    !filters.from &&
                    !filters.to
                      ? "No open cases are assigned to you. If that looks wrong, ask the admin to check that your login is linked to your name in the project managers list."
                      : "No cases match these filters."}
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {rows.map((c) => (
                    <CaseRow
                      key={c.id}
                      c={c}
                      view={view}
                      target={targetByCase.get(c.id!)}
                      gained={progress.get(c.id!)}
                    />
                  ))}
                  <MoreCaseRows view={view} />
                </>
              )}
            </TableBody>
          </ScrollTable>
          <ShownCount />
        </CasesGrowth>
      </Enlarge>
    </div>
  );
}

import { PocInput } from "@/features/cases/components/poc-input";
import { listMonthTargets } from "@/features/targets/queries";
import { currentMonthInCairo } from "@/features/targets/schema";
import { listEmailStatus } from "@/features/client-emails/queries";
import { EMAIL_KINDS } from "@/features/client-emails/schema";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { myPmScope } from "@/features/teams/queries";
import { GrowOnScroll } from "@/components/grow-on-scroll";
import Link from "next/link";
import { cookies } from "next/headers";
import { requireSessionPage } from "@/lib/supabase/dal";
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
import { OPEN_STATUSES, STATUS_LABELS, STREAM_LABELS, isPmLocked } from "@/features/cases/labels";
import {
  getLegacyRule,
  listCases,
  listMonthGains,
  listMonthProgress,
  listMyCaseFigures,
} from "@/features/cases/queries";
import { LIST_STATUSES, caseFiltersSchema, type SortKey } from "@/features/cases/schema";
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

/** Rows added each time the list grows, and where it stops. */
const STEP = 50;
const MOST_ROWS = 500;

/** Saturday that starts the current week, as YYYY-MM-DD (Cairo). */
function currentWeekStart(): string {
  const cairo = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const sinceSaturday = (cairo.getDay() + 1) % 7;
  cairo.setDate(cairo.getDate() - sinceSaturday);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${cairo.getFullYear()}-${pad(cairo.getMonth() + 1)}-${pad(cairo.getDate())}`;
}

/** How many "emails to send" lines the page lists before pointing to Due actions. */
const DUE_EMAILS_SHOWN = 10;

/** The widths of the four working columns a project manager gets. */
const WORK_WIDTHS = [150, 150, 150, 230];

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
  const filters = caseFiltersSchema.parse({ ...picked, page: undefined });
  // The list grows as the person scrolls: `show` is how many rows are up.
  const askedShow = Number.parseInt(first(raw.show) ?? "", 10);
  const show = Math.min(MOST_ROWS, Math.max(STEP, Number.isFinite(askedShow) ? askedShow : STEP));

  const admin = canCreateCase(user);
  const [
    scope,
    { rows, total, progress },
    pms,
    cookieStore,
    legacyRule,
    assignable,
    figures,
    gains,
    targets,
    dueEmails,
  ] = await Promise.all([
    // a team leader's list is the team's (0044): the title says so
    myPmScope(),
    // the month's progress of the rows shown follows the list in the same
    // wait as the other reads, not after all of them
    listCases(filters, show).then(async (list) => ({
      ...list,
      progress: isPm
        ? await listMonthProgress(list.rows.map((c) => c.id!))
        : new Map<string, never>(),
    })),
    listPmsWithOpenCases(filters.pm),
    cookies(),
    getLegacyRule(),
    // the PM column is clickable for an admin: assign, share or unassign
    admin ? listActivePmOptions() : Promise.resolve([]),
    // A project manager works from this list (it was a page of its own, My
    // cases): the totals cover every open case they may act on, whatever the
    // filters show, from a few figures per case.
    isPm ? listMyCaseFigures() : Promise.resolve([]),
    isPm ? listMonthGains() : Promise.resolve(new Map<string, number>()),
    isPm ? listMonthTargets(currentMonthInCairo()) : Promise.resolve([]),
    isPm ? listEmailStatus({ state: "due" }) : Promise.resolve([]),
  ]);
  // Only an issued month counts here (RLS already hides drafts from PMs).
  const targetByCase = new Map(
    targets.filter((t) => t.month_status === "issued").map((t) => [t.case_id, t]),
  );
  const monthTotal = figures.reduce(
    (sum, c) => sum + Number(targetByCase.get(c.id)?.final_egp ?? 0),
    0,
  );
  const totalAmount = figures.reduce((sum, c) => sum + c.amount, 0);
  const totalAchieved = figures.reduce((sum, c) => sum + (gains.get(c.id) ?? 0), 0);
  const earned = figures.reduce((sum, c) => sum + c.poc * c.amount, 0);
  const weekStart = currentWeekStart();
  const notUpdated = figures.filter((c) => !c.pocWeekStart || c.pocWeekStart < weekStart).length;
  // The standard columns, or this person's own choice (kept in their browser).
  const columnKeys = parseColumns(cookieStore.get(COLUMNS_COOKIE)?.value);
  const columns = columnKeys.map(columnByKey);
  const totalWidth =
    columns.reduce((sum, c) => sum + c.width, 0) +
    (isPm ? WORK_WIDTHS.reduce((sum, w) => sum + w, 0) : 0);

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
  const moreHref = href({ show: String(Math.min(MOST_ROWS, show + STEP)) });

  // Clicking a heading sorts by it; clicking the sorted heading flips the direction.
  const activeSort: SortKey = filters.sort ?? "invoice_date";
  const activeDir = filters.dir ?? (filters.sort ? "asc" : "desc");
  function sortProps(col: SortKey) {
    const on = activeSort === col;
    const flipped = activeDir === "asc" ? "desc" : "asc";
    const dir = on ? flipped : col === "delayed_days" ? "desc" : "asc";
    return {
      href: href({ sort: col, dir }),
      sorted: on ? activeDir : null,
    } as const;
  }

  /** The four working cells of a project manager's row. */
  function WorkCells({ c }: { c: (typeof rows)[number] }) {
    const stale = !c.poc_week_start || c.poc_week_start < weekStart;
    const target = targetByCase.get(c.id!);
    const gained = progress.get(c.id!);
    const met = target && gained && gained.achievedPct >= Number(target.final_pct ?? 0);
    // Progress is typed on open cases only; a finished or legacy one is read.
    const open = OPEN_STATUSES.includes(c.status!) && !c.is_legacy;
    return (
      <>
        <TableCell className="text-right tabular-nums">
          {formatPercent(c.poc_current)}
          <div
            className={stale && open ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
          >
            {c.poc_week_start ? `week of ${formatDate(c.poc_week_start)}` : "never"}
          </div>
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {target ? (
            <>
              +{formatPercent(target.final_pct, 1)}
              <div className="text-xs text-muted-foreground">EGP {formatEgp(target.final_egp)}</div>
            </>
          ) : (
            "—"
          )}
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {!gained || (gained.achievedPct === 0 && !target) ? (
            "—"
          ) : (
            <>
              <span
                className={target ? (met ? "text-emerald-700" : "text-destructive") : undefined}
              >
                +{formatPercent(gained.achievedPct, 1)}
              </span>
              <div className="text-xs text-muted-foreground">
                EGP {formatEgp(gained.achievedEgp)}
              </div>
            </>
          )}
        </TableCell>
        <TableCell>
          {open ? <PocInput caseId={c.id!} current={c.poc_current} canLower={false} /> : null}
        </TableCell>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isPm ? (scope.leads ? "My team's cases" : "My cases") : "All cases"}
        description={
          isPm
            ? scope.leads
              ? "Your cases and your team's. Type the current total progress of a case; the increment is worked out for you. Amounts are in EGP before VAT."
              : "Your cases. Type the current total progress of each one; the increment is worked out for you. Amounts are in EGP before VAT."
            : "Works cases, one per paid extra-works invoice. Amounts are in EGP before VAT."
        }
      >
        {isPm ? (
          <Badge variant={notUpdated > 0 ? "destructive" : "secondary"}>
            {notUpdated} not updated this week
          </Badge>
        ) : null}
        {isPm && targetByCase.size > 0 ? (
          <Badge variant="secondary">Target this month: EGP {formatEgp(monthTotal)}</Badge>
        ) : null}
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
      {dueEmails.length > 0 ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm font-medium">Emails to send ({dueEmails.length})</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {dueEmails.slice(0, DUE_EMAILS_SHOWN).map((e) => (
              <li key={`${e.case_id}-${e.kind}`}>
                <Link href={`/cases/${e.case_id}`} className="font-medium hover:underline">
                  {e.case_ref}
                </Link>{" "}
                · {EMAIL_KINDS[e.kind as keyof typeof EMAIL_KINDS] ?? e.kind} email · waiting{" "}
                {e.days_waiting ?? 0} day{e.days_waiting === 1 ? "" : "s"}
              </li>
            ))}
          </ul>
          {dueEmails.length > DUE_EMAILS_SHOWN ? (
            <p className="mt-2 text-sm text-muted-foreground">
              and {dueEmails.length - DUE_EMAILS_SHOWN} more —{" "}
              <Link href="/attention" className="font-medium hover:underline">
                see Due actions
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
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
      <CaseFilters pms={pms} />
      {/* The list scrolls inside its own frame under a heading row that stays
          put; fixed column widths keep the layout from jumping with each
          page's data. The first column opens the case and stays in view while
          the table scrolls sideways. */}
      <ScrollTable
        minWidth={totalWidth}
        footer={
          rows.length < total && show < MOST_ROWS ? (
            <GrowOnScroll href={moreHref} label="Show more" />
          ) : null
        }
      >
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: `${column.width}px` }} />
          ))}
          {isPm ? WORK_WIDTHS.map((w, i) => <col key={i} style={{ width: `${w}px` }} />) : null}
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
            {isPm ? (
              <>
                <TableHead className="text-right">Last progress</TableHead>
                <TableHead className="text-right">Target this month</TableHead>
                <TableHead className="text-right">Achieved this month</TableHead>
                <TableHead>Current progress</TableHead>
              </>
            ) : null}
          </TableRow>
          {/* A project manager's totals: every open case, whatever is filtered. */}
          {isPm && figures.length > 0 ? (
            <TableRow className="bg-muted/60 text-xs font-medium hover:bg-muted/60">
              {columns.map((column, index) => (
                <TableHead
                  key={column.key}
                  className={cn(
                    "h-8 text-foreground",
                    column.right && "text-right tabular-nums",
                    index === 0 && "sticky left-0 z-30 bg-muted",
                  )}
                >
                  {index === 0
                    ? `${figures.length} open case${figures.length === 1 ? "" : "s"}`
                    : column.key === "amount"
                      ? formatEgp(totalAmount)
                      : ""}
                </TableHead>
              ))}
              <TableHead className="h-8 text-right text-foreground tabular-nums">
                {totalAmount > 0 ? formatPercent(earned / totalAmount, 1) : "—"}
              </TableHead>
              <TableHead className="h-8 text-right text-foreground tabular-nums">
                {targetByCase.size > 0 ? `EGP ${formatEgp(monthTotal)}` : "—"}
              </TableHead>
              <TableHead
                className={cn(
                  "h-8 text-right tabular-nums",
                  targetByCase.size > 0 && totalAchieved >= monthTotal
                    ? "text-emerald-700"
                    : "text-foreground",
                )}
              >
                EGP {formatEgp(totalAchieved)}
              </TableHead>
              <TableHead className="h-8" />
            </TableRow>
          ) : null}
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length + (isPm ? WORK_WIDTHS.length : 0)}
                className="h-24 text-center text-muted-foreground"
              >
                {isPm && figures.length === 0 && filters.status === "open"
                  ? "No open cases are assigned to you. If that looks wrong, ask the admin to check that your login is linked to your name in the project managers list."
                  : "No cases match these filters."}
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
                {isPm ? <WorkCells c={c} /> : null}
              </TableRow>
            ))
          )}
        </TableBody>
      </ScrollTable>
      <div className="space-y-1 pb-10">
        <p className="text-center text-sm text-muted-foreground">
          Showing {rows.length.toLocaleString("en-GB")} of {total.toLocaleString("en-GB")}
        </p>
        {rows.length < total && show >= MOST_ROWS ? (
          <p className="text-center text-sm text-muted-foreground">
            The list stops at {MOST_ROWS.toLocaleString("en-GB")} rows: narrow it with the search or
            a filter to reach the rest.
          </p>
        ) : null}
      </div>
    </div>
  );
}

import Link from "next/link";
import { cookies } from "next/headers";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import {
  COLUMNS_COOKIE,
  columnByKey,
  parseColumns,
  type CaseColumnKey,
} from "@/features/cases/columns";
import { caseCell } from "@/features/cases/components/case-cell";
import { ColumnChooser } from "@/features/cases/components/column-chooser";
import { myPmScope } from "@/features/teams/queries";
import { PocInput } from "@/features/cases/components/poc-input";
import {
  MY_CASES_PAGE_SIZE,
  listMonthGains,
  listMonthProgress,
  listMyCaseFigures,
  listMyCases,
} from "@/features/cases/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listMonthTargets } from "@/features/targets/queries";
import { listEmailStatus } from "@/features/client-emails/queries";
import { EMAIL_KINDS } from "@/features/client-emails/schema";
import { currentMonthInCairo } from "@/features/targets/schema";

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

export default async function MyCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  await requireRolePage("project_manager", "admin");
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const q = (one(params.q) ?? "").trim().slice(0, 80);
  const asked = Number.parseInt(one(params.page) ?? "1", 10);
  const askedPage = Number.isFinite(asked) && asked > 0 ? asked : 1;
  const month = currentMonthInCairo();
  // The list comes a page at a time (a PM can hold hundreds of cases); the
  // totals still cover every open case, from a few figures per case.
  // A team leader reads the whole team's cases; this page stays their own.
  const scope = await myPmScope();
  const [{ rows: cases, total, page }, figures, gains, targets, allDueEmails, cookieStore] =
    await Promise.all([
      listMyCases({ q, page: askedPage, pmId: scope.ownPmId }),
      listMyCaseFigures(scope.ownPmId),
      listMonthGains(),
      listMonthTargets(month),
      listEmailStatus({ state: "due" }),
      cookies(),
    ]);
  const mine = new Set(figures.map((f) => f.id));
  const dueEmails = scope.leads ? allDueEmails.filter((e) => mine.has(e.case_id!)) : allDueEmails;
  const pages = Math.max(1, Math.ceil(total / MY_CASES_PAGE_SIZE));
  const pageHref = (target: number) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (target > 1) next.set("page", String(target));
    const text = next.toString();
    return text ? `/my-cases?${text}` : "/my-cases";
  };
  // The same standard columns as All cases (or this person's own choice),
  // then the three that make this the PM's working page.
  const progress = await listMonthProgress(cases.map((c) => c.id!));
  const columnKeys = parseColumns(cookieStore.get(COLUMNS_COOKIE)?.value);
  const columns = columnKeys.map(columnByKey);
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0) + 150 + 150 + 150 + 230;
  // Only an issued month counts here (RLS already hides drafts from PMs).
  const targetByCase = new Map(
    targets.filter((t) => t.month_status === "issued").map((t) => [t.case_id, t]),
  );
  // The totals row: every open case, whatever page or search is showing.
  const monthTotal = figures.reduce(
    (sum, c) => sum + Number(targetByCase.get(c.id)?.final_egp ?? 0),
    0,
  );
  const totalAmount = figures.reduce((sum, c) => sum + c.amount, 0);
  const totalAchieved = figures.reduce((sum, c) => sum + (gains.get(c.id) ?? 0), 0);
  const earned = figures.reduce((sum, c) => sum + c.poc * c.amount, 0);
  const weekStart = currentWeekStart();
  const notUpdated = figures.filter((c) => !c.pocWeekStart || c.pocWeekStart < weekStart).length;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="My cases"
        description="Your open cases. Type the current total progress of each one; the increment is worked out for you."
      >
        <Badge variant={notUpdated > 0 ? "destructive" : "secondary"}>
          {notUpdated} not updated this week
        </Badge>
        {targetByCase.size > 0 ? (
          <Badge variant="secondary">Target this month: EGP {formatEgp(monthTotal)}</Badge>
        ) : null}
        <ColumnChooser current={columnKeys} />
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
      {figures.length > 0 ? (
        <form action="/my-cases" className="flex flex-wrap items-center gap-2">
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search case, unit or client"
            aria-label="Search my cases"
            className="max-w-md"
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
          {q ? (
            <Button asChild variant="ghost">
              <Link href="/my-cases">Clear</Link>
            </Button>
          ) : null}
        </form>
      ) : null}
      {figures.length > 0 && cases.length === 0 ? (
        <p className="text-sm text-muted-foreground">No case of yours matches the search.</p>
      ) : cases.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No open cases are assigned to you. If that looks wrong, ask the admin to check that your
          login is linked to your name in the project managers list.
        </p>
      ) : (
        <ScrollTable minWidth={totalWidth}>
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} style={{ width: `${column.width}px` }} />
            ))}
            <col style={{ width: "150px" }} />
            <col style={{ width: "150px" }} />
            <col style={{ width: "150px" }} />
            <col style={{ width: "230px" }} />
          </colgroup>
          <TableHeader className={STICKY_HEAD}>
            <TableRow>
              {columns.map((column, index) => (
                <TableHead
                  key={column.key}
                  className={cn(
                    column.right && "text-right",
                    index === 0 && "sticky left-0 z-30 bg-background",
                  )}
                >
                  {column.label}
                </TableHead>
              ))}
              <TableHead className="text-right">Last progress</TableHead>
              <TableHead className="text-right">Target this month</TableHead>
              <TableHead className="text-right">Achieved this month</TableHead>
              <TableHead>Current progress</TableHead>
            </TableRow>
            {/* Totals for every case in the list, under the headings. */}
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
                    ? `${figures.length} case${figures.length === 1 ? "" : "s"}`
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
          </TableHeader>
          <TableBody>
            {cases.map((c) => {
              const stale = !c.poc_week_start || c.poc_week_start < weekStart;
              return (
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
                          <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                            {text}
                          </Link>
                        ) : (
                          text
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-right tabular-nums">
                    {formatPercent(c.poc_current)}
                    <div
                      className={
                        stale ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                      }
                    >
                      {c.poc_week_start ? `week of ${formatDate(c.poc_week_start)}` : "never"}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {targetByCase.has(c.id!) ? (
                      <>
                        +{formatPercent(targetByCase.get(c.id!)?.final_pct, 1)}
                        <div className="text-xs text-muted-foreground">
                          EGP {formatEgp(targetByCase.get(c.id!)?.final_egp)}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {(() => {
                      const gained = progress.get(c.id!);
                      const target = targetByCase.get(c.id!);
                      if (!gained || (gained.achievedPct === 0 && !target)) return "—";
                      const met = target && gained.achievedPct >= Number(target.final_pct ?? 0);
                      return (
                        <>
                          <span
                            className={
                              target ? (met ? "text-emerald-700" : "text-destructive") : undefined
                            }
                          >
                            +{formatPercent(gained.achievedPct, 1)}
                          </span>
                          <div className="text-xs text-muted-foreground">
                            EGP {formatEgp(gained.achievedEgp)}
                          </div>
                        </>
                      );
                    })()}
                  </TableCell>
                  <TableCell>
                    <PocInput caseId={c.id!} current={c.poc_current} canLower={false} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </ScrollTable>
      )}
      {total > MY_CASES_PAGE_SIZE ? (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {page} of {pages} · {total} case{total === 1 ? "" : "s"}
            {q ? " match the search" : ""} · the totals cover all your open cases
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
      ) : null}
    </div>
  );
}

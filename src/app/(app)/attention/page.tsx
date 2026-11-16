import Link from "next/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { Badge } from "@/components/ui/badge";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDate, formatPercent } from "@/lib/format";
import { ATTENTION_CHECKS, sortIntoLists, type AttentionKey } from "@/features/attention/checks";
import { listOpenWorksCases } from "@/features/attention/queries";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { STREAM_LABELS, type CaseStatus } from "@/features/cases/labels";
import { isProjectManager } from "@/features/cases/permissions";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * What the open cases still need, as lists with counts. Admins and viewers
 * see every case; a PM sees their own (RLS decides).
 */
export default async function AttentionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireSessionPage();
  const raw = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const cases = await listOpenWorksCases();
  const lists = sortIntoLists(cases, today);
  const pm = first(raw.pm) ?? "";
  const pmNames = [
    ...new Set(cases.map((c) => c.pm_names).filter((n): n is string => Boolean(n))),
  ].sort();

  const wanted = first(raw.check) as AttentionKey | undefined;
  const firstWithCases = lists.find((l) => l.cases.length > 0)?.key;
  const active = lists.find((l) => l.key === wanted)?.key ?? firstWithCases ?? lists[0]!.key;
  const check = ATTENTION_CHECKS.find((c) => c.key === active)!;
  const inPm = (list: typeof cases) => (pm ? list.filter((c) => c.pm_names === pm) : list);
  const shown = inPm(lists.find((l) => l.key === active)!.cases).sort((a, b) =>
    (a.unit_code ?? "").localeCompare(b.unit_code ?? "", undefined, { numeric: true }),
  );
  const clean = inPm(cases).filter((c) => !lists.some((l) => l.cases.includes(c))).length;

  const href = (change: Record<string, string>) => {
    const params = new URLSearchParams();
    if (pm) params.set("pm", pm);
    if (wanted) params.set("check", wanted);
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    return query ? `/attention?${query}` : "/attention";
  };

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="Needs attention"
        description={
          isProjectManager(user)
            ? "What your open cases still need."
            : "What the open works cases still need, so nothing is found by accident."
        }
      >
        <Badge variant="secondary">
          {inPm(cases).length.toLocaleString("en-GB")} open cases · {clean.toLocaleString("en-GB")}{" "}
          with nothing missing
        </Badge>
      </PageHeader>

      {pmNames.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Project manager">
          <Link
            href={href({ pm: "" })}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm",
              !pm ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
            )}
          >
            Every PM
          </Link>
          {pmNames.map((name) => (
            <Link
              key={name}
              href={href({ pm: name })}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm",
                pm === name ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
              )}
            >
              {name}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {lists.map((list) => {
          const info = ATTENTION_CHECKS.find((c) => c.key === list.key)!;
          const n = inPm(list.cases).length;
          return (
            <Link
              key={list.key}
              href={href({ check: list.key })}
              aria-current={list.key === active ? "true" : undefined}
              className={cn(
                "flex flex-col gap-1 rounded-lg border p-3 text-left hover:bg-muted/50",
                list.key === active && "bg-muted",
              )}
            >
              <span className="text-xs text-muted-foreground">{info.label}</span>
              <span
                className={cn(
                  "text-xl font-semibold tabular-nums",
                  n === 0 && "text-muted-foreground",
                )}
              >
                {n.toLocaleString("en-GB")}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="space-y-1">
        <h2 className="text-base font-semibold">
          {check.label}: {shown.length.toLocaleString("en-GB")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {check.why} <span className="text-foreground">To fix: {check.fix}</span>
        </p>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
          Nothing here. Good.
        </p>
      ) : (
        <ScrollTable minWidth={1040}>
          <colgroup>
            {[130, 140, 100, 190, 190, 170, 100, 130].map((width, index) => (
              <col key={index} style={{ width: `${width}px` }} />
            ))}
          </colgroup>
          <TableHeader className={STICKY_HEAD}>
            <TableRow>
              <TableHead>Unit</TableHead>
              <TableHead>Stream</TableHead>
              <TableHead>Quotation</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>PM</TableHead>
              <TableHead className="text-right">Progress</TableHead>
              <TableHead>Max contractual</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="truncate">
                  <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                    {c.unit_code ?? c.case_ref ?? "—"}
                  </Link>
                </TableCell>
                <TableCell>
                  {c.stream ? STREAM_LABELS[c.stream as keyof typeof STREAM_LABELS] : "—"}
                </TableCell>
                <TableCell className="tabular-nums">{c.quotation_id ?? "—"}</TableCell>
                <TableCell className="truncate" title={c.scope_of_work ?? c.service ?? ""}>
                  {c.scope_of_work ?? c.service ?? "—"}
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.status as CaseStatus} schedule={c.schedule_status} />
                </TableCell>
                <TableCell className="truncate" title={c.pm_names ?? ""}>
                  {c.pm_names ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(c.poc_current)}
                  {c.poc_week_start ? (
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(c.poc_week_start)}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(c.max_contractual)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </ScrollTable>
      )}
    </div>
  );
}

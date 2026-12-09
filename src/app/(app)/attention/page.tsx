import { myPmScope } from "@/features/teams/queries";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { cn } from "@/lib/utils";
import { formatDate, formatPercent } from "@/lib/format";
import {
  ATTENTION_CHECKS,
  NEWSLETTER_CHECK,
  actionHref,
  checksOwnedBy,
  sortIntoLists,
  type ActionOwner,
  type AttentionKey,
} from "@/features/attention/checks";
import { listDueFacts, listOpenWorksCases } from "@/features/attention/queries";
import { listNewsletterStatus } from "@/features/newsletter-units/status";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { STREAM_LABELS, type CaseStatus } from "@/features/cases/labels";
import { isProjectManager } from "@/features/cases/permissions";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The hub of due actions: what the open cases still need, as lists with
 * counts, grouped by whose move it is. A PM sees their own cases (RLS
 * decides): their actions, then what waits on the admin. An admin sees every
 * case: their own actions, then the PMs'.
 */
/** The most cases one list shows at a time: a longer one is too heavy a page. */
const MOST_SHOWN = 200;

export default async function AttentionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireSessionPage();
  const raw = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const [openCases, facts, newsletters] = await Promise.all([
    listOpenWorksCases(),
    listDueFacts(),
    listNewsletterStatus("due"),
  ]);
  const cases = openCases.map((c) => ({
    ...c,
    emails_due: facts.emailsDue.get(c.id),
    request_waiting: facts.requestsWaiting.has(c.id),
  }));
  const isPm = isProjectManager(user);
  // A team leader reads the team's cases (0044): the list says whose, and can be narrowed to one PM.
  const leads = isPm && (await myPmScope()).leads;
  // The viewer's own group first.
  const groups: { owner: ActionOwner; title: string }[] = isPm
    ? [
        { owner: "pm", title: leads ? "My team's actions" : "My actions" },
        { owner: "admin", title: "Waiting on the admin" },
      ]
    : user.role === "admin"
      ? [
          { owner: "admin", title: "My actions" },
          { owner: "pm", title: "The PMs' actions" },
        ]
      : [
          { owner: "admin", title: "The admin's actions" },
          { owner: "pm", title: "The PMs' actions" },
        ];
  const lists = sortIntoLists(cases, today);
  const pm = first(raw.pm) ?? "";
  const pmNames = [
    ...new Set(cases.map((c) => c.pm_names).filter((n): n is string => Boolean(n))),
  ].sort();

  const wanted = first(raw.check) as AttentionKey | undefined;
  const order = groups.flatMap((g) => checksOwnedBy(g.owner).map((c) => c.key as AttentionKey));
  const firstWithCases = order.find((key) => lists.find((l) => l.key === key)!.cases.length > 0);
  // Newsletters due are units, not cases: their own card and their own table.
  const onNewsletters = first(raw.check) === NEWSLETTER_CHECK.key;
  const dueNewsletters = (pm ? newsletters.filter((n) => n.pm === pm) : newsletters).sort(
    (a, b) => (b.daysWaiting ?? 100000) - (a.daysWaiting ?? 100000),
  );
  const active = onNewsletters
    ? null
    : (lists.find((l) => l.key === wanted)?.key ?? firstWithCases ?? lists[0]!.key);
  const check = onNewsletters ? NEWSLETTER_CHECK : ATTENTION_CHECKS.find((c) => c.key === active)!;
  const inPm = (list: typeof cases) => (pm ? list.filter((c) => c.pm_names === pm) : list);
  const shown = inPm(lists.find((l) => l.key === active)?.cases ?? []).sort((a, b) =>
    (a.unit_code ?? "").localeCompare(b.unit_code ?? "", undefined, { numeric: true }),
  );
  const clean = inPm(cases).filter((c) => !lists.some((l) => l.cases.includes(c))).length;

  const href = (change: Record<string, string>) => {
    const params = new URLSearchParams();
    if (pm) params.set("pm", pm);
    const current = first(raw.check);
    if (current) params.set("check", current);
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
        title="Due actions"
        description={
          isPm
            ? "Everything due on your open cases: your own actions first, then what waits on the admin."
            : "Everything due on the open works cases, by whose move it is."
        }
      >
        <Badge variant="secondary">
          {inPm(cases).length.toLocaleString("en-GB")} open cases · {clean.toLocaleString("en-GB")}{" "}
          with nothing due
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

      {groups.map((group) => {
        const owned = checksOwnedBy(group.owner);
        const withNewsletters = group.owner === NEWSLETTER_CHECK.owner;
        const total =
          owned.reduce(
            (sum, info) => sum + inPm(lists.find((l) => l.key === info.key)!.cases).length,
            0,
          ) + (withNewsletters ? dueNewsletters.length : 0);
        return (
          <section key={group.owner} className="space-y-2" aria-label={group.title}>
            <h2 className="text-sm font-semibold">
              {group.title}{" "}
              <span className="font-normal text-muted-foreground">
                · {total.toLocaleString("en-GB")}
              </span>
            </h2>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
              {owned.map((info) => {
                const n = inPm(lists.find((l) => l.key === info.key)!.cases).length;
                return (
                  <Link
                    key={info.key}
                    href={href({ check: info.key })}
                    aria-current={info.key === active ? "true" : undefined}
                    className={cn(
                      "flex flex-col gap-1 rounded-lg border p-3 text-left hover:bg-muted/50",
                      info.key === active && "bg-muted",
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
              {withNewsletters ? (
                <Link
                  href={href({ check: NEWSLETTER_CHECK.key })}
                  aria-current={onNewsletters ? "true" : undefined}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border p-3 text-left hover:bg-muted/50",
                    onNewsletters && "bg-muted",
                  )}
                >
                  <span className="text-xs text-muted-foreground">{NEWSLETTER_CHECK.label}</span>
                  <span
                    className={cn(
                      "text-xl font-semibold tabular-nums",
                      dueNewsletters.length === 0 && "text-muted-foreground",
                    )}
                  >
                    {dueNewsletters.length.toLocaleString("en-GB")}
                  </span>
                </Link>
              ) : null}
            </div>
          </section>
        );
      })}

      <div className="space-y-1">
        <h3 className="text-base font-semibold">
          {check.label}:{" "}
          {(onNewsletters ? dueNewsletters.length : shown.length).toLocaleString("en-GB")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {check.why} <span className="text-foreground">To fix: {check.fix}</span>
        </p>
      </div>

      {onNewsletters ? (
        dueNewsletters.length === 0 ? (
          <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
            Nothing here. Good.
          </p>
        ) : (
          <ScrollTable minWidth={900}>
            <colgroup>
              {[150, 220, 190, 130, 130, 110].map((width, index) => (
                <col key={index} style={{ width: `${width}px` }} />
              ))}
            </colgroup>
            <TableHeader className={STICKY_HEAD}>
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>PM</TableHead>
                <TableHead>Last sent</TableHead>
                <TableHead>Due since</TableHead>
                <TableHead className="text-right">Days waiting</TableHead>
              </TableRow>
            </TableHeader>
            <SortBody>
              {dueNewsletters.slice(0, MOST_SHOWN).map((n) => (
                <TableRow key={n.unitId}>
                  <TableCell className="truncate">
                    <Link
                      href={`/newsletters/units/${n.unitId}`}
                      className="font-medium hover:underline"
                    >
                      {n.unitCode}
                    </Link>
                  </TableCell>
                  <TableCell className="truncate" title={n.clientName ?? ""}>
                    {n.clientName ?? "—"}
                  </TableCell>
                  <TableCell className="truncate" title={n.pm ?? ""}>
                    {n.pm ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {n.sentOn ? formatDate(n.sentOn) : "Never sent"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {n.dueOn ? formatDate(n.dueOn) : "Now"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{n.daysWaiting ?? "—"}</TableCell>
                </TableRow>
              ))}
            </SortBody>
          </ScrollTable>
        )
      ) : shown.length === 0 ? (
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
          <SortBody>
            {shown.slice(0, MOST_SHOWN).map((c) => (
              <TableRow key={c.id}>
                <TableCell className="truncate">
                  <Link href={actionHref(active!, c, isPm)} className="font-medium hover:underline">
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
          </SortBody>
        </ScrollTable>
      )}
      {!onNewsletters && shown.length > MOST_SHOWN ? (
        <p className="text-sm text-muted-foreground">
          Showing the first {MOST_SHOWN} of {shown.length.toLocaleString("en-GB")}. The rest appear
          as these are dealt with.
        </p>
      ) : null}
    </div>
  );
}

import { myPmScope } from "@/features/teams/queries";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { naturalCompare } from "@/lib/sort";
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
import { STREAM_LABELS } from "@/features/cases/labels";
import { DueCasesTable, DueNewslettersTable } from "@/features/attention/components/due-tables";
import { isProjectManager } from "@/features/cases/permissions";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The hub of due actions: what the open cases still need, as lists with
 * counts, grouped by whose move it is. A PM sees their own cases (RLS
 * decides): their actions, then what waits on the admin. An admin sees every
 * case: their own actions, then the PMs'.
 */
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
    naturalCompare(a.unit_code ?? "", b.unit_code ?? ""),
  );
  const listed = new Set(lists.flatMap((l) => l.cases));
  const clean = inPm(cases).filter((c) => !listed.has(c)).length;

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
          <DueNewslettersTable
            rows={dueNewsletters.map((n) => ({
              id: n.unitId,
              unitCode: n.unitCode,
              clientName: n.clientName,
              pm: n.pm,
              sentOn: n.sentOn,
              dueOn: n.dueOn,
              daysWaiting: n.daysWaiting,
            }))}
          />
        )
      ) : shown.length === 0 ? (
        <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
          Nothing here. Good.
        </p>
      ) : (
        // every case of the list as plain values: 50 are drawn, the rest on scroll (plan 055)
        <DueCasesTable
          rows={shown.map((c) => ({
            id: c.id,
            href: actionHref(active!, c, isPm),
            unit: c.unit_code ?? c.case_ref ?? "",
            stream: c.stream ? (STREAM_LABELS[c.stream as keyof typeof STREAM_LABELS] ?? "") : "",
            quotation: c.quotation_id,
            scope: c.scope_of_work ?? c.service ?? "",
            status: c.status,
            schedule: c.schedule_status,
            pm: c.pm_names ?? "",
            poc: c.poc_current,
            pocWeek: c.poc_week_start,
            maxContractual: c.max_contractual,
          }))}
        />
      )}
    </div>
  );
}

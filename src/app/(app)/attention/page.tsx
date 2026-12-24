import { PickFilter } from "@/components/pick-filter";
import { PICK_NONE } from "@/lib/picks";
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
  type ActionOwner,
  type AttentionKey,
} from "@/features/attention/checks";
import { getDueActions } from "@/features/attention/queries";
import { getLastFullCopy } from "@/features/data-feeds/queries";
import { getWeeklyUpdate } from "@/features/imports/queries";
import { weeklyLines } from "@/features/imports/weekly";
import { WeeklyUpdate } from "@/features/imports/components/weekly-update";
import { fullCopyAge, fullCopyAgeText } from "@/features/data-feeds/full-copy";
import { STREAM_LABELS } from "@/features/cases/labels";
import { DueCasesTable } from "@/features/attention/components/due-tables";
import {
  LateNewsletters,
  NewsletterList,
  NewsletterNumber,
  TotalWithNewsletters,
} from "@/features/attention/components/late-newsletters";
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
  const isPm = isProjectManager(user);
  const pm = first(raw.pm) ?? "";
  const wanted = first(raw.check);
  // The viewer's own group first.
  const mine: ActionOwner = isPm ? "pm" : "admin";
  const other: ActionOwner = isPm ? "admin" : "pm";
  const order = [mine, other].flatMap((owner) =>
    checksOwnedBy(owner).map((c) => c.key as AttentionKey),
  );
  // The boxes are sorted and counted in the database, in one read (0064).
  // A team leader reads the team's cases (0044): the list says whose, and can be narrowed to one PM.
  // The newsletters due (units, not cases) are asked for by the screen once it
  // is shown: working them out here was half of this screen's processing.
  const [due, scope, lastCopy, weekly] = await Promise.all([
    getDueActions(order, wanted, pm),
    isPm ? myPmScope() : null,
    // the admin's own reminder: the full copy is the only backup (plan 061)
    user.role === "admin" ? getLastFullCopy() : null,
    // and the files of the weekly update (0084)
    user.role === "admin" ? getWeeklyUpdate() : null,
  ]);
  const copyAge = user.role === "admin" ? fullCopyAge(lastCopy, new Date()) : null;
  const leads = scope?.leads ?? false;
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
  const pmNames = due.pmNames;

  // Newsletters due are units, not cases: their own card and their own table.
  const onNewsletters = wanted === NEWSLETTER_CHECK.key;
  const active = onNewsletters ? null : (due.active ?? ATTENTION_CHECKS[0].key);
  const check = onNewsletters ? NEWSLETTER_CHECK : ATTENTION_CHECKS.find((c) => c.key === active)!;
  const shown = [...due.rows].sort((a, b) => naturalCompare(a.unit_code ?? "", b.unit_code ?? ""));

  const drawn = crypto.randomUUID();

  const href = (change: Record<string, string>) => {
    const params = new URLSearchParams();
    if (pm) params.set("pm", pm);
    const current = wanted;
    if (current) params.set("check", current);
    for (const [key, value] of Object.entries(change)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    return query ? `/attention?${query}` : "/attention";
  };

  return (
    // the key changes with each drawing: a screen drawn again asks for the newsletters again
    <LateNewsletters key={`${pm}:${drawn}`} pm={pm}>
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
            {due.open.toLocaleString("en-GB")} open cases · {due.clean.toLocaleString("en-GB")} with
            nothing due
          </Badge>
        </PageHeader>

        {copyAge?.due ? (
          <p
            data-full-copy-due
            className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          >
            {copyAge.days === null
              ? "No full copy of the data has been downloaded yet."
              : `The last full copy of the data was downloaded ${fullCopyAgeText(copyAge.days)}.`}{" "}
            The tool has no automatic backup:{" "}
            <Link href="/data-feeds" className="font-medium underline">
              download a full copy on Data feeds
            </Link>{" "}
            and keep it in the safe shared folder.
          </p>
        ) : null}

        {weekly ? <WeeklyUpdate lines={weeklyLines(weekly, new Date())} /> : null}

        {pmNames.length > 1 ? (
          // several PMs at once, or all but some (plan 090); the buttons under
          // it stay for one click on one PM
          <div className="w-64">
            <PickFilter
              name="pm"
              label="PM"
              options={[
                ...(isPm ? [] : [{ value: PICK_NONE, label: "(No PM)" }]),
                ...pmNames.map((name) => ({ value: name, label: name })),
              ]}
            />
          </div>
        ) : null}
        {pmNames.length > 1 ? (
          <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Project manager">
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
          const total = owned.reduce((sum, info) => sum + due.counts[info.key], 0);
          return (
            <section key={group.owner} className="space-y-2" aria-label={group.title}>
              <h2 className="text-sm font-semibold">
                {group.title}{" "}
                <span className="font-normal text-muted-foreground">
                  ·{" "}
                  {withNewsletters ? (
                    <TotalWithNewsletters base={total} />
                  ) : (
                    total.toLocaleString("en-GB")
                  )}
                </span>
              </h2>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
                {owned.map((info) => {
                  const n = due.counts[info.key];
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
                    <NewsletterNumber box />
                  </Link>
                ) : null}
              </div>
            </section>
          );
        })}

        <div className="space-y-1">
          <h3 className="text-base font-semibold">
            {check.label}:{" "}
            {onNewsletters ? <NewsletterNumber /> : shown.length.toLocaleString("en-GB")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {check.why} <span className="text-foreground">To fix: {check.fix}</span>
          </p>
        </div>

        {onNewsletters ? (
          <NewsletterList />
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
    </LateNewsletters>
  );
}

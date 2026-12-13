/**
 * The work screen: every unit, what each still needs, and the two things you
 * actually change — which patch it is in, and whether its newsletter has gone
 * out.
 *
 * This was two screens (Units and Quick) doing the same job from two angles.
 * They are one screen with a table/cards switch, because deciding "does this
 * need a newsletter?" and "has it gone out?" is one thought, not two.
 *
 * A project manager sees only their own units — enforced by RLS, so this page
 * has no filtering of its own to forget.
 */

import { myPmScope } from "@/features/teams/queries";
import { LoadProblem, isNextSignal } from "@/components/load-problem";
import { newsletterToday, toIsoDate } from "@/lib/newsletter/dates";
import { isMonthlyNewsletter, newsletterDue } from "@/lib/newsletter/due";
import { requireSessionPage } from "@/lib/supabase/dal";
import { latestEdition, listUnitFacets } from "@/features/newsletter-units/queries";
import { listFilteredUnits, type UnitListFilters } from "@/features/newsletter-units/list";
import { UNIT_SORTS } from "@/features/newsletter-units/sorts";
import { canWriteUnit } from "@/features/newsletter-units/permissions";
import { SortMenu } from "@/components/sort-menu";
import { ViewSwitch, type ViewMode } from "@/components/view-switch";
import { UnitFilters } from "@/features/newsletter-units/components/unit-filters";
import { UnitTable, type UnitRow } from "@/features/newsletter-units/components/unit-table";
import { UnitCards } from "@/features/newsletter-units/components/unit-cards";
import { PATCHES } from "@/features/newsletter-units/schema";
import { tidyZone } from "@/lib/newsletter/display-name";
import { clientLine } from "@/lib/newsletter/clients";
import { formatFooterDate } from "@/lib/newsletter/dates";
import { Card, CardContent } from "@/components/ui/card";
import Link from "@/components/link";

export const metadata = { title: "Units" };

const PAGE_SIZE = 50;

export default async function UnitsPage({
  searchParams,
}: {
  searchParams: Promise<UnitListFilters & { view?: string; page?: string }>;
}) {
  const user = await requireSessionPage();
  const filters = await searchParams;
  const view: ViewMode = filters.view === "cards" ? "cards" : "table";

  const loaded = await Promise.all([
    listFilteredUnits(filters),
    listUnitFacets(),
    latestEdition(),
    myPmScope(),
  ]).catch((error: unknown) => ({ error }));
  if ("error" in loaded) {
    if (isNextSignal(loaded.error)) throw loaded.error;
    return <LoadProblem what="The newsletter units list" error={loaded.error} />;
  }
  const [{ units, all, showFinished, sort }, facets, edition, scope] = loaded;
  const namesOf = (pms: string | null) => (pms ?? "").split(" / ").map((n) => n.trim());

  /*
    Links carry the current filters, so opening a unit from "needs photos" lands
    on a page that knows it is 4 of 133 — and whose Next walks that run rather
    than the whole programme.
  */
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string" && value) query.set(key, value);
  }
  const suffix = query.size > 0 ? `?${query}` : "";

  const today = toIsoDate(newsletterToday());
  const rows: UnitRow[] = units.map((row) => ({
    id: row.unit.id,
    displayName: row.unit.display_name,
    unitCode: row.unit.unit_code,
    // The line as the newsletter prints it, so the list and the page agree.
    clientName: clientLine(row.unit.client_name, {
      titles: (row.unit.client_titles as Record<string, string> | null) ?? {},
      shown: row.unit.client_shown,
    }),
    // Tidied, not raw: the query emits "Ancient Hill" and "Ancient hill" for the
    // same place.
    zone: tidyZone(row.unit.zone),
    assignedPm: row.unit.assigned_pm,
    patch: row.unit.patch,
    state: row.state,
    progressPercent: row.figures.progressPercent,
    verdict: row.figures.verdict,
    quotesIncluded: row.included.length,
    quotesTotal: row.unit.quotations.length,
    lastReleased: row.lastReleased,
    lastSent: row.lastSent,
    // 14 days after the latest one sent (Before Delivery: a month), or now if none was
    nextDue: newsletterDue(row.lastSent, today, isMonthlyNewsletter(row.unit.delivery)).dueOn,
    dueNow: newsletterDue(row.lastSent, today, isMonthlyNewsletter(row.unit.delivery)).isDue,
    sentThisCycle: Boolean(
      edition &&
      row.unit.edition_units?.some(
        (link) => link.edition_id === edition.id && link.sent_at !== null,
      ),
    ),
    needsNewsletter: row.needsNewsletter,
    holdReason: row.unit.hold_reason,
    casesOnHold: row.unit.quotations.filter((q) => q.project_status.trim().toLowerCase() === "hold")
      .length,
    // a team leader works on the team's units as on their own (0045)
    canWrite: canWriteUnit(user, { mine: true }),
  }));

  const owed = rows.filter((r) => r.needsNewsletter && r.dueNow && !r.sentThisCycle).length;

  // A page at a time: the whole list is worked out (filters and sorts need it),
  // but only one page is sent to the browser.
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(filters.page ?? "1", 10) || 1));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (n: number) => {
    const q = new URLSearchParams(query);
    if (n > 1) q.set("page", String(n));
    else q.delete("page");
    return q.size > 0 ? `/newsletters/units?${q}` : "/newsletters/units";
  };

  // Two fixed patches; a unit is put in one from its row, by its PM or an admin.
  const patches = [...PATCHES];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Units</h1>
          <p className="text-muted-foreground text-sm">
            {edition?.footer_label ?? "Newsletter"} · {formatFooterDate(newsletterToday())} — every
            newsletter is as of today.
          </p>
        </div>
        <div className="text-right">
          <p className="text-muted-foreground text-sm">
            {units.length === all.length
              ? `${units.length} unit${units.length === 1 ? "" : "s"}`
              : `${units.length} of ${all.length} units`}
          </p>
          <p className="text-muted-foreground text-xs">
            {owed === 0
              ? "no newsletter due here"
              : `${owed} due (every 14 days from the last one sent; Before Delivery every month)`}
          </p>
        </div>
      </div>

      <UnitFilters zones={facets.zones} pms={facets.pms} patches={patches}>
        <SortMenu options={UNIT_SORTS} current={sort} />
        <ViewSwitch current={view} />
      </UnitFilters>

      {units.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {all.length === 0 && !filters.q && !filters.zone && !filters.pm
              ? "No units yet: a unit appears here once one of its Works cases is open."
              : all.length > 0 && !showFinished
                ? "Nothing matches. Every unit that does is already finished — tick “Include finished” to see them."
                : "No units match those filters."}
          </CardContent>
        </Card>
      ) : view === "cards" ? (
        <UnitCards
          rows={pageRows}
          patches={patches}
          editionId={edition?.id ?? null}
          suffix={suffix}
        />
      ) : (
        <UnitTable
          rows={pageRows}
          patches={patches}
          editionId={edition?.id ?? null}
          suffix={suffix}
          sort={sort}
        />
      )}
      {pages > 1 ? (
        <nav className="flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="underline underline-offset-4">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {pages} · units {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, rows.length)}
          </span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="underline underline-offset-4">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}

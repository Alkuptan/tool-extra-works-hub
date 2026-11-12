import "server-only";

/**
 * Everything needed to export a whole cycle in one go.
 *
 * Only READY units are fetched — at least one ticked quotation and at least one
 * chosen photo — and the join is filtered so each unit arrives carrying only its
 * ticked quotations and chosen photos. That keeps the payload to what the
 * newsletters actually render rather than the whole programme.
 */

import { fromIsoDate } from "@/lib/newsletter/dates";
import {
  resolveTheme,
  templateKindFor,
  type NewsletterTheme,
  type ThemeOverrides,
} from "@/lib/newsletter/theme";
import type { NewsletterView } from "@/lib/newsletter/view-model";
import { getTemplateOverrides } from "@/features/newsletter-design/queries";
import { rankBy, sortFromParams, sortRows, type SortState } from "@/lib/sort";
import { EXPORT_SORTS, type ExportSortField } from "./export-sorts";
import { unitToNewsletterView } from "./to-view";
import type { UnitDetail } from "@/features/newsletter-units/queries";
import { getUnits, latestEdition, listUnits } from "@/features/newsletter-units/queries";

/** One newsletter ready to be written into a combined file. */
export interface ExportableNewsletter {
  unitId: string;
  unitCode: string;
  displayName: string;
  view: NewsletterView;
  theme: NewsletterTheme;
}

/**
 * How many newsletters one batch may cover.
 *
 * The owner works in patches of roughly sixty, so a hundred is comfortably above
 * a real batch while staying a number a laptop can finish. The newsletters are
 * rasterised a few at a time (see batch-export.tsx), so this is no longer a
 * memory ceiling — it is a "how long am I willing to wait" ceiling.
 */
export const BATCH_EXPORT_LIMIT = 100;

/**
 * How many rows the query itself will fetch.
 *
 * Deliberately far above BATCH_EXPORT_LIMIT: finished and already-sent units are
 * removed AFTER the rows arrive, so fetching only a batch's worth would silently
 * hide units further down the alphabet. Comfortably above the whole programme
 * (317 units), and still a hard stop.
 */
const QUERY_CEILING = 600;

/** What the Export screen can narrow the batch down to. */
export interface ExportFilters {
  zone?: string;
  assignedPm?: string;
  /** One patch, so a Monday's worth of units exports in one click. */
  patch?: string;
  /** Finished units are excluded unless this is on — none of them need sending. */
  includeComplete?: boolean;
  /** Leave out whatever has already been ticked as sent this cycle. */
  unsentOnly?: boolean;
  /** One of EXPORT_SORTS. */
  sort?: string;
  dir?: string;
}

/** Worst first, as on the dashboard. */
const verdictRank = rankBy([
  "AT RISK",
  "BEHIND",
  "ON TRACK",
  "AHEAD",
  "NOT DUE",
  "COMPLETED",
] as const);

export async function listReadyNewsletters(filters: ExportFilters = {}): Promise<{
  items: ExportableNewsletter[];
  cappedAt: number | null;
  sort: SortState<ExportSortField>;
}> {
  const [summaries, edition, templates] = await Promise.all([
    listUnits({ zone: filters.zone, assignedPm: filters.assignedPm }),
    latestEdition(),
    getTemplateOverrides(),
  ]);
  // Ready = something to say AND something to show.
  const readyIds = summaries
    .filter(
      (u) =>
        (!filters.patch || u.patch === filters.patch) &&
        u.quotations.some((q) => q.include_in_newsletter) &&
        u.unit_photos.some((p) => p.is_selected) &&
        !(
          filters.unsentOnly &&
          edition &&
          u.edition_units.some((link) => link.edition_id === edition.id && link.sent_at !== null)
        ),
    )
    .slice(0, QUERY_CEILING)
    .map((u) => u.id);
  const data = (await getUnits(readyIds)).sort((a, b) =>
    a.display_name.localeCompare(b.display_name),
  );

  const footerLabel = edition?.footer_label ?? "Bi-Weekly Newsletter";
  const footerDate = edition ? fromIsoDate(edition.footer_date)! : new Date();

  // Already sent this cycle? Dropped before the cap is applied, so filtering
  // never costs the batch a unit that still needs sending.
  const rows = data;

  const built = rows.map((row) => {
    const unit: UnitDetail = row;
    const view = unitToNewsletterView(unit, {
      footerLabel,
      footerDate,
      photoUrl: (photo) => `/photo/${photo.id}`,
    });
    const kind = templateKindFor({
      hasSchedule: view.ganttRows.length > 0,
      delivery: unit.delivery,
    });
    return {
      unitId: unit.id,
      unitCode: unit.unit_code,
      displayName: unit.display_name,
      view,
      theme: resolveTheme(
        templates[kind],
        (unit.design_overrides as ThemeOverrides | null) ?? null,
      ),
    };
  });

  /*
    Out of the batch by default: finished work needs no newsletter, and neither
    does work at 0% — there is nothing to report yet, and the owner asked never
    to be prompted for it. Either can still be exported deliberately by ticking
    "include finished".
  */
  const wanted = filters.includeComplete
    ? built
    : built.filter((item) => !item.view.isComplete && item.view.progressPercent > 0);

  const sort = sortFromParams<ExportSortField>(filters, EXPORT_SORTS, {
    field: "name",
    direction: "asc",
  });
  const ordered = sortRows(
    wanted,
    (item) => {
      switch (sort.field) {
        case "progress":
          return item.view.progressPercent;
        case "verdict":
          return verdictRank(item.view.verdict);
        default:
          return item.displayName;
      }
    },
    sort.direction,
    (item) => item.displayName,
  );

  // The cap is applied AFTER ordering, so "the first 100" means the first 100 of
  // what the owner asked to see rather than the first 100 alphabetically.
  const cappedAt = ordered.length > BATCH_EXPORT_LIMIT ? BATCH_EXPORT_LIMIT : null;
  return { items: ordered.slice(0, BATCH_EXPORT_LIMIT), cappedAt, sort };
}

/**
 * Turn database rows into the newsletter view model.
 *
 * The one place where stored rows meet the calculation engine. Kept free of
 * `server-only` so the unit page can pass the result straight into a client
 * component for the export buttons.
 *
 * Dates arrive from Postgres `date` columns as "YYYY-MM-DD" strings and are
 * parsed to local midnight — never through `new Date(string)` on its own, which
 * would treat them as UTC and shift them a day (DECISIONS 0003).
 */

import { fromIsoDate } from "@/lib/newsletter/dates";
import type { QuotationFigures, ScheduleVerdict, Stage } from "@/lib/newsletter/types";
import { aggregateQuotations } from "@/lib/newsletter/aggregate";
import { BD_FOOTER_LABEL } from "@/lib/newsletter/before-delivery";
import { clientLine } from "@/lib/newsletter/clients";
import {
  buildNewsletterView,
  type GanttRow,
  type NewsletterPhoto,
  type NewsletterView,
} from "@/lib/newsletter/view-model";
import type { Tables } from "@/lib/supabase/database.types";
import type { QuotationRow, UnitDetail } from "@/features/newsletter-units/queries";

function toDate(iso: string | null): Date | null {
  return iso ? fromIsoDate(iso) : null;
}

/** One stored quotation as the calculation engine wants it. */
export function toQuotationFigures(
  quotation: Pick<
    QuotationRow,
    | "quote_number"
    | "invoice_value"
    | "scope_of_work"
    | "progress"
    | "planned_start_date"
    | "max_contractual_date"
    | "project_status"
    | "notes"
  >,
  assignedPm: string | null,
): QuotationFigures {
  return {
    quoteNumber: quotation.quote_number,
    invoiceValue: Number(quotation.invoice_value),
    scopeOfWork: quotation.scope_of_work,
    // numeric(5,4) comes back as a string from PostgREST.
    progress: Number(quotation.progress),
    plannedStartDate: toDate(quotation.planned_start_date),
    maxContractualDate: toDate(quotation.max_contractual_date),
    projectStatus: quotation.project_status,
    assignedPm,
    notes: quotation.notes,
  };
}

type Delivery = "after_delivery" | "before_delivery";

/**
 * One case as the engine wants it, for a unit of the given stream. For a
 * Before Delivery unit the start / finish are the case's Before Delivery
 * window start and expected finish (docs/SPEC.md thing 17); for After
 * Delivery, planned start and Max Contractual.
 */
export function figuresForCase(
  quotation: QuotationRow,
  assignedPm: string | null,
  delivery: Delivery,
): QuotationFigures {
  const figures = toQuotationFigures(quotation, assignedPm);
  if (delivery !== "before_delivery") return figures;
  return {
    ...figures,
    plannedStartDate: toDate(quotation.bd_window_start),
    maxContractualDate: toDate(quotation.bd_expected_finish),
  };
}

const BD_VERDICT: Record<string, ScheduleVerdict> = {
  at_risk: "AT RISK",
  behind: "BEHIND",
  on_track: "ON TRACK",
  ahead: "AHEAD",
  not_due: "NOT DUE",
  completed: "COMPLETED",
};
// The worst one speaks for the unit.
const BD_ORDER: ScheduleVerdict[] = [
  "AT RISK",
  "BEHIND",
  "ON TRACK",
  "AHEAD",
  "NOT DUE",
  "COMPLETED",
];

/** The unit's Before Delivery status: the worst of its ticked cases'. */
export function beforeDeliveryVerdict(ticked: readonly QuotationRow[]): ScheduleVerdict | null {
  let worst: ScheduleVerdict | null = null;
  for (const q of ticked) {
    // Hold has no verdict of its own on the page; it reads as Behind.
    const verdict = q.bd_status === "hold" ? "BEHIND" : BD_VERDICT[q.bd_status ?? ""];
    if (!verdict) continue;
    if (worst === null || BD_ORDER.indexOf(verdict) < BD_ORDER.indexOf(worst)) worst = verdict;
  }
  return worst;
}

/** The latest contractual delivery date among the ticked cases. */
function latestDelivery(ticked: readonly QuotationRow[]): Date | null {
  const latest = ticked
    .map((q) => q.contractual_delivery_date)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  return latest ? toDate(latest) : null;
}

/**
 * The ticked cases' total in US dollars, or null when any of them was not
 * invoiced in dollars: the page then keeps the amount in LE.
 */
function dollars(ticked: readonly QuotationRow[]): number | null {
  if (ticked.length === 0) return null;
  let sum = 0;
  for (const q of ticked) {
    if (q.amount_usd === null) return null;
    sum += q.amount_usd;
  }
  return Math.round(sum);
}

/**
 * The figures every list shows for a unit (progress, verdict, complete…),
 * the same way the newsletter itself works them out.
 */
export function unitFigures(
  unit: {
    delivery: Delivery;
    assigned_pm: string | null;
    poc_override: number | null;
    hold_reason?: string | null;
  },
  ticked: readonly QuotationRow[],
  asOf: Date,
) {
  const figures = aggregateQuotations(
    ticked.map((q) => figuresForCase(q, unit.assigned_pm, unit.delivery)),
    asOf,
    { pocOverridePercent: unit.poc_override },
  );
  // The same word the page prints: finished wins, then a hold, then the schedule.
  const verdict: ScheduleVerdict | null = figures.isComplete
    ? "COMPLETED"
    : unit.hold_reason
      ? "ON HOLD"
      : unit.delivery === "before_delivery"
        ? beforeDeliveryVerdict(ticked)
        : figures.verdict;
  return { ...figures, verdict };
}

/**
 * Which photos go on the page, in the owner's order.
 *
 * `photoUrl` builds the address the browser actually loads. Photos must be
 * served from this tool's own origin, because both exporters read their pixels
 * and the browser forbids that across origins (DECISIONS 0007).
 */
function toPhotos(
  photos: readonly Tables<"unit_photos">[],
  photoUrl: (photo: Tables<"unit_photos">) => string,
): NewsletterPhoto[] {
  return photos
    .filter((photo) => photo.is_selected)
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
    .map((photo) => ({ url: photoUrl(photo), description: photo.description }));
}

/** The Gantt rows, one per quotation that has a schedule with bars. */
function toGanttRows(unit: UnitDetail, includedQuoteIds: ReadonlySet<string>): GanttRow[] {
  const rows: GanttRow[] = [];

  for (const quotation of unit.quotations) {
    if (!includedQuoteIds.has(quotation.id)) continue;
    const schedule = quotation.gantt_schedules;
    if (!schedule) continue;

    const activities = schedule.gantt_activities
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .flatMap((activity) => {
        const start = toDate(activity.start_date);
        const finish = toDate(activity.finish_date);
        // A bar with an unreadable date cannot be drawn; skipping it is better
        // than rendering the chart at the wrong scale.
        if (!start || !finish) return [];
        return [{ name: activity.name, start, finish, tone: activity.tone }];
      });

    if (activities.length === 0) continue;
    rows.push({
      // Fall back to the scope of work, which is what the samples show on the band.
      label: schedule.row_label.trim() || quotation.scope_of_work,
      activities,
    });
  }

  return rows;
}

export interface ToViewOptions {
  /** The edition supplying the footer label and date. */
  footerLabel: string;
  footerDate: Date;
  /** How to turn a stored photo into a same-origin URL. */
  photoUrl: (photo: Tables<"unit_photos">) => string;
}

/**
 * Build the newsletter for one unit from its stored rows.
 *
 * Only the quotations the owner ticked take part — in the figures, in the
 * project summary, and in the Gantt.
 */
export function unitToNewsletterView(unit: UnitDetail, options: ToViewOptions): NewsletterView {
  const included = unit.quotations.filter((q) => q.include_in_newsletter);
  const includedIds = new Set(included.map((q) => q.id));

  return buildNewsletterView({
    unit: {
      displayName: unit.display_name,
      /*
        The printed line, not the raw cell. A unit can have several clients in
        one cell, and the owner chooses which of them the page names and what
        each is called — see `src/lib/newsletter/clients.ts`.
      */
      clientName: clientLine(unit.client_name, {
        titles: (unit.client_titles as Record<string, string> | null) ?? {},
        shown: unit.client_shown,
      }),
      concernsOverride: (unit.concerns_override as string[] | null) ?? null,
      stageOverride: (unit.stage_override as Stage | null) ?? null,
      // Checked rather than assumed: PostgREST returns this `numeric` as a JSON
      // number, so it arrives already typed. Written back and read again it
      // came out as 73.5, typeof number. Worth knowing, because a string here
      // would fail the aggregate's `typeof === "number"` test and silently
      // behave as "no override" — a wrong figure on a client's page with
      // nothing on screen to explain it.
      pocOverridePercent: unit.poc_override,
      onHold: Boolean(unit.hold_reason),
    },
    quotations: included.map((q) => figuresForCase(q, unit.assigned_pm, unit.delivery)),
    // "Photos only" is a choice: a timeline that is built is kept, not shown.
    ganttRows: unit.schedule_plan === "photos_only" ? [] : toGanttRows(unit, includedIds),
    beforeDelivery:
      unit.delivery === "before_delivery"
        ? {
            contractualDelivery: latestDelivery(included),
            verdict: beforeDeliveryVerdict(included),
            monthly: true,
            amountUsd: dollars(included),
          }
        : null,
    photos: toPhotos(unit.unit_photos, options.photoUrl),
    photoSplit: unit.photo_split === "side_by_side" ? "side_by_side" : null,
    // Before Delivery goes out once a month, whatever the cycle is called.
    footerLabel: unit.delivery === "before_delivery" ? BD_FOOTER_LABEL : options.footerLabel,
    footerDate: options.footerDate,
  });
}

/**
 * Building a time schedule from a template.
 *
 * A template is the activities of one kind of work, each with its share of the
 * working days, the days of mobilization before the work starts, and the days
 * of handing over at its end. Given the start date and the contractual duration
 * it lays the bars out one after another: mobilization before the start, then
 * every activity for its share, then handing over up to the finish date. The
 * result is an ordinary schedule — every bar stays editable.
 *
 * Pure and I/O-free, so it is trivially testable and can run on either side.
 */

import { addCalendarDays, fromIsoDate, toIsoDate } from "./dates";

export interface TemplateActivity {
  name: string;
  /** A weight, not a strict percentage: 2 and 1 share the days 2 to 1. */
  share: number;
}

export interface ScheduleTemplate {
  id: string;
  name: string;
  /** Scopes of work this template is offered first for. */
  products: string[];
  /** Contractual durations offered, in days from the start to the finish date. */
  durations: number[];
  /** Days before the start date; not part of the contractual duration. */
  mobilizationDays: number;
  activities: TemplateActivity[];
  /** Handing over, the last days of the duration: for a shorter job… */
  handoverDaysShort: number;
  /** …and for one of at least `handoverLongFrom` days. */
  handoverDaysLong: number;
  handoverLongFrom: number;
}

export interface TemplateBar {
  name: string;
  startDate: string;
  finishDate: string;
  tone: "normal";
}

export const MOBILIZATION_NAME = "Mobilization";
export const HANDOVER_NAME = "Handing Over";

/**
 * Share `days` between weights so the parts add up exactly.
 *
 * Largest remainder: every part gets its whole days, and the days left over go
 * to the parts that were cut the most. When there are enough days, nothing is
 * left with none.
 */
export function shareDays(days: number, weights: readonly number[]): number[] {
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (days <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (Math.max(0, w) / total) * days);
  const parts = exact.map((value) => Math.floor(value));
  let left = days - parts.reduce((sum, p) => sum + p, 0);
  const order = exact
    .map((value, index) => ({ index, cut: value - Math.floor(value) }))
    .sort((a, b) => b.cut - a.cut || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index] += 1;
    left -= 1;
  }
  // No weighted activity is left without a day while a longer one can lend it.
  if (days >= weights.filter((w) => w > 0).length) {
    for (let i = 0; i < parts.length; i++) {
      if (weights[i] > 0 && parts[i] === 0) {
        const donor = parts.indexOf(Math.max(...parts));
        parts[donor] -= 1;
        parts[i] = 1;
      }
    }
  }
  return parts;
}

/** The days handing over takes for a contractual duration: short, or long from a threshold. */
export function handoverDaysFor(
  template: Pick<ScheduleTemplate, "handoverDaysShort" | "handoverDaysLong" | "handoverLongFrom">,
  durationDays: number,
): number {
  return durationDays >= template.handoverLongFrom
    ? template.handoverDaysLong
    : template.handoverDaysShort;
}

/**
 * The bars of `template` for work that starts on `startIso` and has
 * `durationDays` of contractual duration.
 *
 * The contractual duration does not include mobilization: mobilization is the
 * days BEFORE the start date, ending the day before it. The duration is counted
 * the way a quotation's is, from the start date to the finish date, so 120 days
 * from 1 January finishes on 1 May. Handing over takes the last days of the
 * duration (never more than half of it), and the activities share what is
 * before it. Returns null when the start date is unreadable or there is
 * nothing to lay out.
 */
export function buildFromTemplate(
  template: Pick<
    ScheduleTemplate,
    | "mobilizationDays"
    | "activities"
    | "handoverDaysShort"
    | "handoverDaysLong"
    | "handoverLongFrom"
  >,
  startIso: string,
  durationDays: number,
): TemplateBar[] | null {
  const start = fromIsoDate(startIso);
  if (!start || !Number.isFinite(durationDays) || durationDays < 1) return null;
  const activities = template.activities.filter((a) => a.name.trim() && a.share > 0);
  const mobilization = Math.max(0, Math.round(template.mobilizationDays));
  if (activities.length === 0 && mobilization <= 0) return null;

  const bars: TemplateBar[] = [];
  const bar = (name: string, from: number, length: number) => {
    bars.push({
      name,
      startDate: toIsoDate(addCalendarDays(start, from)),
      finishDate: toIsoDate(addCalendarDays(start, from + length - 1)),
      tone: "normal",
    });
  };

  if (mobilization > 0) bar(MOBILIZATION_NAME, -mobilization, mobilization);
  if (activities.length === 0) return bars;

  // Day 0 is the start date and day `durationDays` the finish date.
  const allDays = Math.round(durationDays) + 1;
  const handover = Math.min(
    Math.max(0, Math.round(handoverDaysFor(template, Math.round(durationDays)))),
    Math.floor(allDays / 2),
  );
  const lengths = shareDays(
    allDays - handover,
    activities.map((a) => a.share),
  );
  let day = 0;
  activities.forEach((activity, index) => {
    if (lengths[index] <= 0) return;
    bar(activity.name.trim(), day, lengths[index]);
    day += lengths[index];
  });
  if (handover > 0) bar(HANDOVER_NAME, allDays - handover, handover);
  return bars;
}

/** The templates in the order to offer them for a scope of work: its own first. */
export function templatesForScope<T extends Pick<ScheduleTemplate, "products">>(
  templates: readonly T[],
  scopeOfWork: string,
): { own: T[]; others: T[] } {
  const scope = scopeOfWork.trim().toLocaleLowerCase();
  const own: T[] = [];
  const others: T[] = [];
  for (const template of templates) {
    const suits =
      scope.length > 0 && template.products.some((p) => p.trim().toLocaleLowerCase() === scope);
    (suits ? own : others).push(template);
  }
  return { own, others };
}

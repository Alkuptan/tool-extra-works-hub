/**
 * Building a time schedule from a template.
 *
 * A template is the activities of one kind of work, each with its share of the
 * working days, plus the days of mobilization before them. Given a start date
 * and a total duration it lays the bars out one after another: mobilization
 * first, then every activity for its share of the days that are left. The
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
  /** Total durations offered, in days from the start to the finish date. */
  durations: number[];
  mobilizationDays: number;
  activities: TemplateActivity[];
}

export interface TemplateBar {
  name: string;
  startDate: string;
  finishDate: string;
  tone: "normal";
}

export const MOBILIZATION_NAME = "Mobilization";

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

/**
 * The bars of `template` from `startIso`, finishing `totalDays` later.
 *
 * `totalDays` is counted the way a quotation's duration is: from the start date
 * to the finish date, so 120 days from 1 January finishes on 1 May. Mobilization
 * never takes more than half of a short job. Returns null when the start date
 * is unreadable or there is nothing to lay out.
 */
export function buildFromTemplate(
  template: Pick<ScheduleTemplate, "mobilizationDays" | "activities">,
  startIso: string,
  totalDays: number,
): TemplateBar[] | null {
  const start = fromIsoDate(startIso);
  if (!start || !Number.isFinite(totalDays) || totalDays < 1) return null;
  const activities = template.activities.filter((a) => a.name.trim() && a.share > 0);
  if (activities.length === 0 && template.mobilizationDays <= 0) return null;

  // Day 0 is the start date and day `totalDays` the finish date.
  const allDays = Math.round(totalDays) + 1;
  const mobilization =
    activities.length === 0
      ? allDays
      : Math.min(Math.max(0, template.mobilizationDays), Math.floor(allDays / 2));

  const bars: TemplateBar[] = [];
  const bar = (name: string, from: number, length: number) => {
    bars.push({
      name,
      startDate: toIsoDate(addCalendarDays(start, from)),
      finishDate: toIsoDate(addCalendarDays(start, from + length - 1)),
      tone: "normal",
    });
  };

  let day = 0;
  if (mobilization > 0) {
    bar(MOBILIZATION_NAME, 0, mobilization);
    day = mobilization;
  }
  const lengths = shareDays(
    allDays - mobilization,
    activities.map((a) => a.share),
  );
  activities.forEach((activity, index) => {
    if (lengths[index] <= 0) return;
    bar(activity.name.trim(), day, lengths[index]);
    day += lengths[index];
  });
  return bars.length > 0 ? bars : null;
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

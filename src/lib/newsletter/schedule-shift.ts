/**
 * Re-date a whole schedule so it starts on a new day.
 *
 * This is what makes a schedule reusable. A "Unit Extension" schedule built once
 * carries the shape of the work — how long mobilisation takes, that concrete
 * follows excavation, where the gaps are. Copying it to another unit should keep
 * that shape and simply move it in time: pick the new start date and every other
 * date follows. The owner then edits whatever does not fit.
 *
 * Pure and I/O-free, so it is trivially testable and can run on either side.
 */

import { addCalendarDays, diffCalendarDays, fromIsoDate, toIsoDate } from "./dates";

/** The minimum an activity needs for its dates to be shifted. */
export interface DatedActivity {
  startDate: string;
  finishDate: string;
}

/**
 * The earliest start date in a schedule, as an ISO calendar date.
 *
 * Uses the earliest rather than the first row's, because the owner can reorder
 * bars and the top one is not necessarily the one that starts soonest.
 */
export function earliestStart(activities: readonly DatedActivity[]): string | null {
  const starts = activities.map((a) => a.startDate).filter((s) => s.length > 0);
  if (starts.length === 0) return null;
  // ISO calendar dates sort correctly as plain strings.
  return starts.reduce((earliest, candidate) => (candidate < earliest ? candidate : earliest));
}

/**
 * Move every date so the schedule begins on `newStartIso`.
 *
 * Each activity keeps its own length and its distance from the schedule's start,
 * so durations and the gaps between activities are preserved exactly. Returns the
 * activities untouched if there is nothing to anchor on or the new date is
 * unreadable — silently mangling dates would be far worse than doing nothing.
 */
export function shiftActivityDates<T extends DatedActivity>(
  activities: readonly T[],
  newStartIso: string,
): T[] {
  const anchor = earliestStart(activities);
  const newStart = fromIsoDate(newStartIso);
  if (!anchor || !newStart) return [...activities];

  const anchorDate = fromIsoDate(anchor);
  if (!anchorDate) return [...activities];

  const offset = diffCalendarDays(anchorDate, newStart);
  if (offset === 0) return [...activities];

  return activities.map((activity) => {
    const start = fromIsoDate(activity.startDate);
    const finish = fromIsoDate(activity.finishDate);
    return {
      ...activity,
      startDate: start ? toIsoDate(addCalendarDays(start, offset)) : activity.startDate,
      finishDate: finish ? toIsoDate(addCalendarDays(finish, offset)) : activity.finishDate,
    };
  });
}

/** How many calendar days a schedule spans, start to finish. */
export function scheduleSpanDays(activities: readonly DatedActivity[]): number | null {
  const start = earliestStart(activities);
  if (!start) return null;
  const finishes = activities.map((a) => a.finishDate).filter((f) => f.length > 0);
  if (finishes.length === 0) return null;
  const latest = finishes.reduce((last, candidate) => (candidate > last ? candidate : last));

  const from = fromIsoDate(start);
  const to = fromIsoDate(latest);
  if (!from || !to) return null;
  return diffCalendarDays(from, to);
}

/** Mobilization is not work that can be half done: after a hold it starts again. */
function isMobilization(name: string | undefined): boolean {
  return /mobili[sz]/i.test(name ?? "");
}

/**
 * Put a pause (a hold, a client delay, a stoppage) into a schedule and move
 * what it touches.
 *
 * The pause runs from `startIso` to `finishIso`, both days included, so it is
 * `finish − start + 1` days long.
 *   - An activity that starts on or after the pause starts later by that many
 *     days, keeping its length.
 *   - An activity under way when the pause starts is SPLIT in two: the part
 *     done before the pause stays where it is, and the rest becomes a second
 *     bar that starts the day after the pause ends. Its total working length
 *     is unchanged.
 *   - Mobilization is the exception: a pause during it means mobilizing again,
 *     so the whole of it moves to start the day after the pause ends, and
 *     everything after it moves by the same amount.
 *   - An activity that finished before the pause is left alone.
 * The pause itself is returned as a new bar, placed before the first bar that
 * comes after it. Returns null when the dates cannot be read or are the wrong
 * way round — nothing is changed rather than guessed.
 */
export function insertPause<T extends DatedActivity & { name?: string }>(
  activities: readonly T[],
  pause: { startIso: string; finishIso: string },
  makeBar: (startDate: string, finishDate: string) => T,
  /** Names the second half of a split activity; by default "<name> (cont.)". */
  continuedName: (name: string) => string = (name) => `${name} (cont.)`,
): { activities: T[]; days: number; pushed: number; split: number; restarted: number } | null {
  const pauseStart = fromIsoDate(pause.startIso);
  const pauseFinish = fromIsoDate(pause.finishIso);
  if (!pauseStart || !pauseFinish) return null;
  const days = diffCalendarDays(pauseStart, pauseFinish) + 1;
  if (days < 1) return null;
  const resume = addCalendarDays(pauseFinish, 1);

  const underWay = (a: T) => {
    const start = fromIsoDate(a.startDate);
    const finish = fromIsoDate(a.finishDate);
    return Boolean(
      start &&
      finish &&
      start.getTime() < pauseStart.getTime() &&
      finish.getTime() >= pauseStart.getTime(),
    );
  };
  // A mobilization caught by the pause starts again after it; what follows
  // moves by as much as the mobilization did, so the sequence is kept.
  const mobilizing = activities.filter((a) => underWay(a) && isMobilization(a.name));
  const earliestMobStart = mobilizing
    .map((a) => fromIsoDate(a.startDate)!)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const shift = earliestMobStart ? diffCalendarDays(earliestMobStart, resume) : days;

  let pushed = 0;
  let split = 0;
  let restarted = 0;
  const out: { activity: T; after: boolean }[] = [];
  for (const activity of activities) {
    const start = fromIsoDate(activity.startDate);
    const finish = fromIsoDate(activity.finishDate);
    if (!start || !finish) {
      out.push({ activity, after: false });
      continue;
    }
    const later = (date: Date) => toIsoDate(addCalendarDays(date, shift));
    if (start.getTime() >= pauseStart.getTime()) {
      pushed += 1;
      out.push({
        activity: { ...activity, startDate: later(start), finishDate: later(finish) },
        after: true,
      });
    } else if (finish.getTime() >= pauseStart.getTime()) {
      if (isMobilization(activity.name)) {
        restarted += 1;
        out.push({
          activity: { ...activity, startDate: later(start), finishDate: later(finish) },
          after: true,
        });
      } else {
        split += 1;
        // the part done before the pause…
        out.push({
          activity: { ...activity, finishDate: toIsoDate(addCalendarDays(pauseStart, -1)) },
          after: false,
        });
        // …and the rest, from the day work comes back
        out.push({
          activity: {
            ...activity,
            ...(activity.name === undefined ? {} : { name: continuedName(activity.name) }),
            startDate: later(pauseStart),
            finishDate: later(finish),
          },
          after: true,
        });
      }
    } else {
      out.push({ activity, after: false });
    }
  }

  const bar = makeBar(toIsoDate(pauseStart), toIsoDate(pauseFinish));
  const first = out.findIndex((item) => item.after);
  const at = first === -1 ? out.length : first;
  const list = out.map((item) => item.activity);
  return {
    activities: [...list.slice(0, at), bar, ...list.slice(at)],
    days,
    pushed,
    split,
    restarted,
  };
}

/**
 * Re-dating a reused schedule.
 *
 * The promise this makes to the owner: copy a schedule, choose a new start date,
 * and everything else moves with it — same activity lengths, same gaps. If that
 * is wrong, a copied schedule quietly misrepresents the work, so it is pinned
 * here in detail.
 */

import { describe, expect, it } from "vitest";
import { addCalendarDays, fromIsoDate, toIsoDate } from "@/lib/newsletter/dates";
import {
  earliestStart,
  insertPause,
  scheduleSpanDays,
  shiftActivityDates,
} from "@/lib/newsletter/schedule-shift";

/** Cyan 11's real Unit Extension schedule, transcribed from the supplied slide. */
const CY_11_SCHEDULE = [
  { name: "Mobilization", startDate: "2026-03-30", finishDate: "2026-04-28" },
  { name: "Scaffolding/Dismantling", startDate: "2026-04-29", finishDate: "2026-05-26" },
  { name: "Excavation and Foundation", startDate: "2026-05-27", finishDate: "2026-06-23" },
  { name: "Concrete Works", startDate: "2026-06-24", finishDate: "2026-07-21" },
  { name: "Block Works", startDate: "2026-07-22", finishDate: "2026-08-20" },
  { name: "External Paint and Plaster", startDate: "2026-08-21", finishDate: "2026-09-17" },
  { name: "Handing Over", startDate: "2026-09-18", finishDate: "2026-09-24" },
];

/** Days between two ISO calendar dates. */
function days(fromIso: string, toIso: string): number {
  const from = fromIsoDate(fromIso)!;
  const to = fromIsoDate(toIso)!;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

describe("finding the anchor", () => {
  it("takes the earliest start, not the top row", () => {
    // The owner can reorder bars, so the first row is not necessarily first.
    const reordered = [CY_11_SCHEDULE[3], CY_11_SCHEDULE[0], CY_11_SCHEDULE[1]];
    expect(earliestStart(reordered)).toBe("2026-03-30");
  });

  it("returns nothing for an empty schedule", () => {
    expect(earliestStart([])).toBeNull();
  });
});

describe("shifting a schedule to a new start date", () => {
  const shifted = shiftActivityDates(CY_11_SCHEDULE, "2027-01-11");

  it("starts on exactly the date asked for", () => {
    expect(shifted[0].startDate).toBe("2027-01-11");
  });

  it("keeps every activity the same length", () => {
    CY_11_SCHEDULE.forEach((original, index) => {
      expect(days(shifted[index].startDate, shifted[index].finishDate)).toBe(
        days(original.startDate, original.finishDate),
      );
    });
  });

  it("keeps the gaps between activities", () => {
    for (let i = 1; i < CY_11_SCHEDULE.length; i++) {
      expect(days(shifted[i - 1].finishDate, shifted[i].startDate)).toBe(
        days(CY_11_SCHEDULE[i - 1].finishDate, CY_11_SCHEDULE[i].startDate),
      );
    }
  });

  it("keeps the overall span identical", () => {
    expect(scheduleSpanDays(shifted)).toBe(scheduleSpanDays(CY_11_SCHEDULE));
    // Cyan 11: 30 Mar → 24 Sep.
    expect(scheduleSpanDays(CY_11_SCHEDULE)).toBe(178);
  });

  it("carries the activity names through untouched", () => {
    expect(shifted.map((a) => a.name)).toEqual(CY_11_SCHEDULE.map((a) => a.name));
  });

  it("shifts backwards just as happily", () => {
    const earlier = shiftActivityDates(CY_11_SCHEDULE, "2025-11-01");
    expect(earlier[0].startDate).toBe("2025-11-01");
    expect(scheduleSpanDays(earlier)).toBe(scheduleSpanDays(CY_11_SCHEDULE));
  });

  it("survives a leap day", () => {
    // 2028 is a leap year; a naive month-arithmetic shift drifts here.
    const leap = shiftActivityDates(CY_11_SCHEDULE, "2028-02-20");
    expect(leap[0].startDate).toBe("2028-02-20");
    expect(days(leap[0].startDate, leap[0].finishDate)).toBe(
      days(CY_11_SCHEDULE[0].startDate, CY_11_SCHEDULE[0].finishDate),
    );
    expect(scheduleSpanDays(leap)).toBe(178);
  });

  it("survives Egypt's daylight-saving change", () => {
    // Clocks move in late April; adding milliseconds would land a day early.
    const across = shiftActivityDates(
      [{ name: "x", startDate: "2026-04-20", finishDate: "2026-05-20" }],
      "2026-04-25",
    );
    expect(across[0].startDate).toBe("2026-04-25");
    expect(across[0].finishDate).toBe("2026-05-25");
  });

  it("shifts a reordered schedule by the same offset for every row", () => {
    const reordered = [CY_11_SCHEDULE[3], CY_11_SCHEDULE[0], CY_11_SCHEDULE[6]];
    const result = shiftActivityDates(reordered, "2027-01-11");
    const offset = days("2026-03-30", "2027-01-11");
    reordered.forEach((original, index) => {
      expect(result[index].startDate).toBe(
        toIsoDate(addCalendarDays(fromIsoDate(original.startDate)!, offset)),
      );
    });
  });
});

describe("refusing to mangle anything", () => {
  it("leaves the schedule alone when the new date is unreadable", () => {
    expect(shiftActivityDates(CY_11_SCHEDULE, "not-a-date")).toEqual(CY_11_SCHEDULE);
  });

  it("leaves the schedule alone when the date is unchanged", () => {
    expect(shiftActivityDates(CY_11_SCHEDULE, "2026-03-30")).toEqual(CY_11_SCHEDULE);
  });

  it("handles an empty schedule", () => {
    expect(shiftActivityDates([], "2027-01-11")).toEqual([]);
  });
});

describe("putting a hold into a schedule", () => {
  const bar = (startDate: string, finishDate: string) => ({ name: "Hold", startDate, finishDate });

  it("pushes what starts on or after the hold, and leaves what finished before it", () => {
    // a 10-day hold from 27 May (the day Excavation was to start) to 5 June
    const result = insertPause(
      CY_11_SCHEDULE,
      { startIso: "2026-05-27", finishIso: "2026-06-05" },
      bar,
    )!;
    expect(result.days).toBe(10);
    expect(result.pushed).toBe(5);
    expect(result.split).toBe(0);
    const names = result.activities.map((a) => a.name);
    expect(names.slice(0, 4)).toEqual([
      "Mobilization",
      "Scaffolding/Dismantling",
      "Hold",
      "Excavation and Foundation",
    ]);
    // untouched before the hold
    expect(result.activities[0]).toEqual(CY_11_SCHEDULE[0]);
    expect(result.activities[1]).toEqual(CY_11_SCHEDULE[1]);
    // the hold itself
    expect(result.activities[2]).toMatchObject({
      startDate: "2026-05-27",
      finishDate: "2026-06-05",
    });
    // every later activity: ten days later, same length, same gaps
    for (let i = 2; i < CY_11_SCHEDULE.length; i++) {
      const before = CY_11_SCHEDULE[i]!;
      const after = result.activities[i + 1]!;
      expect(days(before.startDate, after.startDate)).toBe(10);
      expect(days(before.finishDate, after.finishDate)).toBe(10);
    }
    // work restarts the day after the hold ends
    expect(result.activities[3]!.startDate).toBe("2026-06-06");
    expect(result.activities.at(-1)!.finishDate).toBe("2026-10-04");
  });

  it("an activity under way is split in two around the hold", () => {
    // the hold starts in the middle of Concrete Works (24 Jun – 21 Jul, 28 days)
    const result = insertPause(
      CY_11_SCHEDULE,
      { startIso: "2026-07-01", finishIso: "2026-07-07" },
      bar,
    )!;
    expect(result.days).toBe(7);
    expect(result.split).toBe(1);
    expect(result.restarted).toBe(0);
    expect(result.pushed).toBe(3);
    const names = result.activities.map((a) => a.name);
    expect(names.slice(3, 7)).toEqual([
      "Concrete Works",
      "Hold",
      "Concrete Works (cont.)",
      "Block Works",
    ]);
    // the part done before the hold: 24–30 June (7 days)
    expect(result.activities[3]).toMatchObject({
      startDate: "2026-06-24",
      finishDate: "2026-06-30",
    });
    // the rest from the day after the hold: 8–28 July (21 days), 28 in all
    expect(result.activities[5]).toMatchObject({
      startDate: "2026-07-08",
      finishDate: "2026-07-28",
    });
    expect(days("2026-06-24", "2026-06-30") + 1 + days("2026-07-08", "2026-07-28") + 1).toBe(28);
    // what follows moves by the length of the hold
    const block = result.activities.find((a) => a.name === "Block Works")!;
    expect(block).toMatchObject({ startDate: "2026-07-29", finishDate: "2026-08-27" });
  });

  it("a hold during mobilization makes mobilization start again after it", () => {
    // Mobilization is 30 Mar – 28 Apr (30 days); the hold is 10–19 April
    const result = insertPause(
      CY_11_SCHEDULE,
      { startIso: "2026-04-10", finishIso: "2026-04-19" },
      bar,
    )!;
    expect(result.restarted).toBe(1);
    expect(result.split).toBe(0);
    expect(result.pushed).toBe(6);
    expect(result.activities[0]!.name).toBe("Hold");
    // the whole of it starts the day after the hold ends, same 30 days
    const mobilization = result.activities.find((a) => a.name === "Mobilization")!;
    expect(mobilization).toMatchObject({ startDate: "2026-04-20", finishDate: "2026-05-19" });
    expect(days(mobilization.startDate, mobilization.finishDate)).toBe(29);
    // everything after it moves by the same 21 days, so the sequence is kept
    const scaffolding = result.activities.find((a) => a.name === "Scaffolding/Dismantling")!;
    expect(scaffolding.startDate).toBe("2026-05-20");
    expect(days("2026-04-29", scaffolding.startDate)).toBe(21);
    expect(days(mobilization.finishDate, scaffolding.startDate)).toBe(1);
    expect(result.activities.some((a) => a.name.includes("(cont.)"))).toBe(false);
  });

  it("a hold before mobilization pushes mobilization to after it", () => {
    const result = insertPause(
      CY_11_SCHEDULE,
      { startIso: "2026-03-25", finishIso: "2026-04-03" },
      bar,
    )!;
    expect(result.days).toBe(10);
    expect(result.pushed).toBe(7);
    expect(result.activities[0]!.name).toBe("Hold");
    const mobilization = result.activities[1]!;
    expect(mobilization).toMatchObject({ name: "Mobilization", startDate: "2026-04-09" });
    // it begins after the hold has ended
    expect(mobilization.startDate > "2026-04-03").toBe(true);
  });

  it("a hold after everything is simply added at the end; a one-day hold is one day", () => {
    const late = insertPause(
      CY_11_SCHEDULE,
      { startIso: "2026-12-01", finishIso: "2026-12-01" },
      bar,
    )!;
    expect(late.days).toBe(1);
    expect(late.pushed + late.split + late.restarted).toBe(0);
    expect(late.activities.at(-1)!.name).toBe("Hold");
    expect(late.activities.slice(0, -1)).toEqual(CY_11_SCHEDULE);
  });

  it("changes nothing when the dates are missing or the wrong way round", () => {
    expect(insertPause(CY_11_SCHEDULE, { startIso: "", finishIso: "2026-06-05" }, bar)).toBeNull();
    expect(
      insertPause(CY_11_SCHEDULE, { startIso: "2026-06-05", finishIso: "2026-06-01" }, bar),
    ).toBeNull();
  });
});

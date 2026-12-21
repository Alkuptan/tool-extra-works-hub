import { describe, expect, it } from "vitest";
import { byWeek, unseenCount, type NewCase } from "@/features/cases/new-cases";

const DAY = 86_400_000;
const now = Date.parse("2026-12-21T10:00:00Z");
const added = (id: string, daysAgo: number): NewCase => ({
  id,
  ref: id,
  unit: null,
  client: null,
  zone: null,
  stream: null,
  addedAt: new Date(now - daysAgo * DAY).toISOString(),
});
const cases = [added("a", 0.5), added("b", 3), added("c", 8), added("d", 13), added("e", 20)];

describe("the new cases bell (plan 080)", () => {
  it("lists the last 7 days and the 7 days before, nothing older", () => {
    const weeks = byWeek(cases, now);
    expect(weeks.thisWeek.map((c) => c.id)).toEqual(["a", "b"]);
    expect(weeks.lastWeek.map((c) => c.id)).toEqual(["c", "d"]);
  });

  it("counts what was added since the bell was last opened", () => {
    // never opened: the last 7 days
    expect(unseenCount(cases, null, now)).toBe(2);
    // opened a day ago: only what came after
    expect(unseenCount(cases, now - DAY, now)).toBe(1);
    // opened just now: nothing
    expect(unseenCount(cases, now, now)).toBe(0);
    // opened ten days ago: everything since
    expect(unseenCount(cases, now - 10 * DAY, now)).toBe(3);
  });
});

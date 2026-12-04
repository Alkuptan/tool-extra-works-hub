/**
 * Filling a time schedule from a template.
 *
 * The promise: choose a start date and a total duration, and the bars run from
 * that start to exactly that finish, mobilization first, with no gap and no
 * overlap between one activity and the next.
 */

import { describe, expect, it } from "vitest";
import { diffCalendarDays, fromIsoDate } from "@/lib/newsletter/dates";
import {
  buildFromTemplate,
  shareDays,
  templatesForScope,
} from "@/lib/newsletter/schedule-template";

const CORE_AND_SHELL = {
  mobilizationDays: 30,
  activities: [
    { name: "Scaffolding/Dismantling and Demolishing Works", share: 10 },
    { name: "Earth Works", share: 12 },
    { name: "Concrete Works", share: 28 },
    { name: "Block Works", share: 22 },
    { name: "Plaster Works", share: 16 },
    { name: "External Painting", share: 12 },
  ],
};

const days = (from: string, to: string) => diffCalendarDays(fromIsoDate(from)!, fromIsoDate(to)!);

describe("shareDays", () => {
  it("adds up exactly to the days given", () => {
    for (const total of [7, 61, 91, 121, 151]) {
      const parts = shareDays(total, [10, 12, 28, 22, 16, 12]);
      expect(parts.reduce((sum, p) => sum + p, 0)).toBe(total);
    }
  });

  it("follows the weights, which need not add up to 100", () => {
    expect(shareDays(30, [2, 1])).toEqual([20, 10]);
  });

  it("leaves no activity without a day while there are enough days", () => {
    expect(shareDays(3, [98, 1, 1])).toEqual([1, 1, 1]);
  });

  it("gives nothing when there are no days or no weights", () => {
    expect(shareDays(0, [1, 1])).toEqual([0, 0]);
    expect(shareDays(10, [0, 0])).toEqual([0, 0]);
  });
});

describe("buildFromTemplate", () => {
  it("runs from the start date to the total duration later", () => {
    const bars = buildFromTemplate(CORE_AND_SHELL, "2027-01-01", 120)!;
    expect(bars[0]).toMatchObject({ name: "Mobilization", startDate: "2027-01-01" });
    expect(days(bars[0].startDate, bars[0].finishDate)).toBe(29);
    expect(bars.at(-1)!.name).toBe("External Painting");
    expect(days("2027-01-01", bars.at(-1)!.finishDate)).toBe(120);
    expect(bars).toHaveLength(7);
  });

  it("starts every activity the day after the one before it ends", () => {
    const bars = buildFromTemplate(CORE_AND_SHELL, "2027-03-15", 150)!;
    for (let i = 1; i < bars.length; i++) {
      expect(days(bars[i - 1].finishDate, bars[i].startDate)).toBe(1);
      expect(bars[i].finishDate >= bars[i].startDate).toBe(true);
    }
  });

  it("keeps mobilization fixed while the activities stretch with the total", () => {
    const short = buildFromTemplate(CORE_AND_SHELL, "2027-01-01", 90)!;
    const long = buildFromTemplate(CORE_AND_SHELL, "2027-01-01", 150)!;
    expect(short[0].finishDate).toBe(long[0].finishDate);
    const concrete = (bars: typeof short) => {
      const bar = bars.find((b) => b.name === "Concrete Works")!;
      return days(bar.startDate, bar.finishDate) + 1;
    };
    expect(concrete(long)).toBeGreaterThan(concrete(short));
  });

  it("never lets mobilization take more than half of a short job", () => {
    const bars = buildFromTemplate(CORE_AND_SHELL, "2027-01-01", 20)!;
    expect(days(bars[0].startDate, bars[0].finishDate) + 1).toBe(10);
    expect(days("2027-01-01", bars.at(-1)!.finishDate)).toBe(20);
  });

  it("leaves mobilization out when the template has none", () => {
    const bars = buildFromTemplate({ ...CORE_AND_SHELL, mobilizationDays: 0 }, "2027-01-01", 60)!;
    expect(bars[0].name).toBe("Scaffolding/Dismantling and Demolishing Works");
    expect(bars[0].startDate).toBe("2027-01-01");
  });

  it("refuses an unreadable start date, a zero duration and an empty template", () => {
    expect(buildFromTemplate(CORE_AND_SHELL, "soon", 120)).toBeNull();
    expect(buildFromTemplate(CORE_AND_SHELL, "2027-01-01", 0)).toBeNull();
    expect(
      buildFromTemplate({ mobilizationDays: 0, activities: [] }, "2027-01-01", 120),
    ).toBeNull();
  });
});

describe("templatesForScope", () => {
  const templates = [
    { id: "a", products: ["Unit Extension", "Outdoor Room"] },
    { id: "b", products: ["Swimming Pool"] },
    { id: "c", products: [] },
  ];

  it("puts the templates of the quotation's own product first, whatever the letter case", () => {
    const { own, others } = templatesForScope(templates, " unit extension ");
    expect(own.map((t) => t.id)).toEqual(["a"]);
    expect(others.map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("offers everything as others when nothing matches", () => {
    expect(templatesForScope(templates, "Networks").own).toEqual([]);
    expect(templatesForScope(templates, "").others).toHaveLength(3);
  });
});

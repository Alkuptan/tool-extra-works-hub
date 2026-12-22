import { describe, expect, it } from "vitest";
import { WEEKLY_FILES, weekStart, weeklyLines } from "@/features/imports/weekly";

describe("the admin's weekly update (0084)", () => {
  it("the week starts on Sunday, by El Gouna's calendar", () => {
    // Tuesday 22 December 2026
    expect(weekStart(new Date("2026-12-22T09:00:00Z"))).toBe("2026-12-20");
    // a Sunday is its own week's start
    expect(weekStart(new Date("2026-12-20T05:00:00Z"))).toBe("2026-12-20");
    // Saturday 22:30 UTC is already Sunday in El Gouna
    expect(weekStart(new Date("2026-12-26T22:30:00Z"))).toBe("2026-12-27");
  });

  it("a file is due until it is uploaded in the week; a file never uploaded is due", () => {
    const now = new Date("2026-12-22T09:00:00Z");
    const lines = weeklyLines(
      {
        sales: "2026-12-20T08:00:00Z", // this week's Sunday
        inventory: "2026-12-19T20:00:00Z", // the Saturday before
        readiness: null,
        gs_quotations: "2026-12-21T10:00:00Z",
      },
      now,
    );
    const due = Object.fromEntries(lines.map((l) => [l.key, l.due]));
    expect(lines).toHaveLength(WEEKLY_FILES.length);
    expect(due.sales).toBe(false);
    expect(due.inventory).toBe(true);
    expect(due.readiness).toBe(true);
    expect(due.gs_quotations).toBe(false);
    expect(due.re_agreements).toBe(true);
    expect(lines.find((l) => l.key === "inventory")?.last).toBe("2026-12-19");
  });
});

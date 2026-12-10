import { describe, expect, it } from "vitest";
import { canWorkOutFigures } from "@/features/figures/permissions";
import { figuresHealth, type FiguresState } from "@/features/figures/schema";

const now = new Date("2026-12-10T12:00:00Z");
const state = (over: Partial<FiguresState>): FiguresState => ({
  fullAt: "2026-12-10T00:10:00Z",
  ranAt: "2026-12-10T11:50:00Z",
  redoAsked: false,
  waiting: 0,
  lastCheck: { at: "2026-12-10T11:50:00Z", drift: 0, lookedAt: 300 },
  ...over,
});

describe("saved case figures: what the admin's card says", () => {
  it("is fine when worked out today and the last check found nothing", () => {
    expect(figuresHealth(state({}), now)).toBe("ok");
  });
  it("says so before the first full run", () => {
    expect(figuresHealth(state({ fullAt: null }), now)).toBe("never");
  });
  it("warns when the last full run is more than 26 hours old", () => {
    expect(figuresHealth(state({ fullAt: "2026-12-09T09:59:00Z" }), now)).toBe("late");
    expect(figuresHealth(state({ fullAt: "2026-12-09T10:01:00Z" }), now)).toBe("ok");
  });
  it("warns when the last check found a difference", () => {
    expect(
      figuresHealth(
        state({ lastCheck: { at: "2026-12-10T11:50:00Z", drift: 2, lookedAt: 300 } }),
        now,
      ),
    ).toBe("differs");
  });
  it("puts a stopped job before a difference", () => {
    expect(
      figuresHealth(
        state({
          fullAt: "2026-12-08T00:10:00Z",
          lastCheck: { at: "2026-12-08T00:10:00Z", drift: 2, lookedAt: 300 },
        }),
        now,
      ),
    ).toBe("late");
  });
});

describe("saved case figures: who may ask for everything again", () => {
  it("an admin only", () => {
    expect(canWorkOutFigures({ role: "admin", is_active: true })).toBe(true);
    expect(canWorkOutFigures({ role: "admin", is_active: false })).toBe(false);
    expect(canWorkOutFigures({ role: "project_manager", is_active: true })).toBe(false);
    expect(canWorkOutFigures({ role: "member", is_active: true })).toBe(false);
  });
});

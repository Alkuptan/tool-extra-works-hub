/**
 * Where a unit stands on having a timeline.
 *
 * "Photos only" is the owner's choice and wins, also over a timeline that is
 * built: that timeline is kept and simply not shown (plan 030).
 */

import { describe, expect, it } from "vitest";
import { scheduleStateOf } from "@/lib/newsletter/schedule-state";

describe("scheduleStateOf", () => {
  it("is photos only when chosen, even with a timeline built or out of date", () => {
    expect(scheduleStateOf({ plan: "photos_only", schedulesBuilt: 0, hasDrift: false })).toBe(
      "photos-only",
    );
    expect(scheduleStateOf({ plan: "photos_only", schedulesBuilt: 2, hasDrift: false })).toBe(
      "photos-only",
    );
    expect(scheduleStateOf({ plan: "photos_only", schedulesBuilt: 1, hasDrift: true })).toBe(
      "photos-only",
    );
  });

  it("reports an out-of-date timeline ahead of having one", () => {
    expect(scheduleStateOf({ plan: "timeline", schedulesBuilt: 1, hasDrift: true })).toBe(
      "out-of-date",
    );
    expect(scheduleStateOf({ plan: null, schedulesBuilt: 1, hasDrift: false })).toBe(
      "has-timeline",
    );
  });

  it("without a timeline, follows the decision", () => {
    expect(scheduleStateOf({ plan: "timeline", schedulesBuilt: 0, hasDrift: false })).toBe(
      "needs-timeline",
    );
    expect(scheduleStateOf({ plan: null, schedulesBuilt: 0, hasDrift: false })).toBe("undecided");
  });
});

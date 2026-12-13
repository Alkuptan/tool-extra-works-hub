import { describe, expect, it } from "vitest";
import { fullCopyAge, fullCopyAgeText, readFullCopyNote } from "@/features/data-feeds/full-copy";

const now = new Date("2026-12-13T10:00:00Z");

describe("the weekly full copy", () => {
  it("is due when none was ever noted", () => {
    expect(fullCopyAge(null, now)).toEqual({ days: null, due: true });
  });
  it("is not due for six days, and due from the seventh", () => {
    expect(fullCopyAge({ at: "2026-12-13T08:00:00Z", by: "A" }, now)).toEqual({
      days: 0,
      due: false,
    });
    expect(fullCopyAge({ at: "2026-12-06T10:30:00Z", by: "A" }, now)).toEqual({
      days: 6,
      due: false,
    });
    expect(fullCopyAge({ at: "2026-12-06T10:00:00Z", by: "A" }, now)).toEqual({
      days: 7,
      due: true,
    });
  });
  it("never counts below zero when the clocks disagree", () => {
    expect(fullCopyAge({ at: "2026-12-13T10:05:00Z", by: null }, now).days).toBe(0);
  });
  it("reads the setting: a note, or nothing", () => {
    expect(readFullCopyNote(null)).toBeNull();
    expect(readFullCopyNote("2026-12-13")).toBeNull();
    expect(readFullCopyNote({ at: "not a date" })).toBeNull();
    expect(readFullCopyNote({ at: "2026-12-13T08:00:00Z", by: " " })).toEqual({
      at: "2026-12-13T08:00:00Z",
      by: null,
    });
    expect(readFullCopyNote({ at: "2026-12-13T08:00:00Z", by: "Dev Admin" })).toEqual({
      at: "2026-12-13T08:00:00Z",
      by: "Dev Admin",
    });
  });
  it("says how long ago in plain words", () => {
    expect(fullCopyAgeText(0)).toBe("today");
    expect(fullCopyAgeText(1)).toBe("yesterday");
    expect(fullCopyAgeText(9)).toBe("9 days ago");
  });
});

import { describe, expect, it } from "vitest";
import { handSetText } from "@/features/cases/sequence-text";

describe("a hand-set date on a case that follows another", () => {
  it("says nothing when no date was set by hand", () => {
    expect(handSetText({ start: null, finish: null })).toBeNull();
  });
  it("names the date set by hand", () => {
    expect(handSetText({ start: "2026-03-12", finish: null })).toMatch(
      /^Planned start \(.*2026\) is$/,
    );
    expect(handSetText({ start: null, finish: "2026-05-01" })).toMatch(
      /^Planned finish \(.*2026\) is$/,
    );
  });
  it("names both", () => {
    expect(handSetText({ start: "2026-03-12", finish: "2026-05-01" })).toMatch(
      /^Planned start \(.*\) and planned finish \(.*\) are$/,
    );
  });
});

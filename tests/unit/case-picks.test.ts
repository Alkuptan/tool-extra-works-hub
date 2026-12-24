import { describe, expect, it } from "vitest";
import { pickAllows, readPick, tickedOf, writePick } from "@/lib/picks";
import { caseFiltersSchema } from "@/features/cases/schema";

const all = ["none", "Golf", "Marina", "North Bay", "Tawila"];

describe("a tick list of the cases filters (plan 088)", () => {
  it("everything ticked is no filter", () => {
    expect(writePick(all, new Set(all))).toBe("");
  });

  it("a few ticked: only these; a few unticked: all but these", () => {
    expect(writePick(all, new Set(["Golf", "Marina"]))).toBe("Golf|Marina");
    expect(writePick(all, new Set(["none", "Golf", "Marina", "Tawila"]))).toBe("!North Bay");
  });

  it("reads the address back to the same ticks", () => {
    for (const ticked of [["Golf"], ["none", "Tawila"], ["none", "Golf", "Marina", "Tawila"]]) {
      const text = writePick(all, new Set(ticked));
      expect([...tickedOf(all, readPick(text))].sort()).toEqual([...ticked].sort());
    }
  });

  it("an address saved before, with one value, still means that value", () => {
    expect(readPick("Golf")).toEqual({ not: false, values: ["Golf"] });
    expect([
      ...tickedOf(all, readPick("golf"), (a, b) => a.toLowerCase() === b.toLowerCase()),
    ]).toEqual(["Golf"]);
  });

  it("a line passes by the values it carries: a case of two PMs, a line with none", () => {
    expect(pickAllows(null, [])).toBe(true);
    expect(pickAllows(readPick("Ali|Mona"), ["Mona", "Samir"])).toBe(true);
    expect(pickAllows(readPick("Ali"), ["Mona"])).toBe(false);
    expect(pickAllows(readPick("!Mona"), ["Mona", "Samir"])).toBe(false);
    expect(pickAllows(readPick("!Mona"), [])).toBe(true);
    expect(pickAllows(readPick("none"), [])).toBe(true);
    expect(pickAllows(readPick("!none"), [])).toBe(false);
  });

  it("the filters take several values and refuse a value they do not know", () => {
    const shape = caseFiltersSchema.shape;
    expect(shape.status.safeParse("in_progress|hold").success).toBe(true);
    expect(shape.status.safeParse("!completed|cancelled").success).toBe(true);
    expect(shape.status.safeParse("in_progress|gone").success).toBe(false);
    expect(shape.pm.safeParse("none|22222222-0000-4000-8000-000000000001").success).toBe(true);
    expect(shape.pm.safeParse("somebody").success).toBe(false);
    expect(shape.zone.safeParse("!Golf|none").success).toBe(true);
    expect(shape.zone.safeParse("Golf%").success).toBe(false);
    expect(shape.sched.safeParse("behind|delayed").success).toBe(true);
  });
});

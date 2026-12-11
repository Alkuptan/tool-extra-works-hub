import { describe, expect, it } from "vitest";
import { pmTargetFigures } from "@/features/targets/progress";
import { targetRow } from "@/features/targets/rows";

type Line = {
  case_id: string;
  pm_names: string | null;
  unit_code: string;
  scope: string;
  contractor: string;
  deadline_date: string;
  current_poc: number;
  final_pct: number;
  poc_now: number;
  amount_before_vat_egp: number;
  deadline_pct: number;
  raised_pct: number;
  override_pct: number | null;
  override_note: string | null;
  target_hold: boolean;
  target_hold_note: string | null;
};
const base: Line = {
  case_id: "c1",
  pm_names: "Mona",
  unit_code: "U-1",
  scope: "Pool",
  contractor: "Builder",
  deadline_date: "2026-11-20",
  current_poc: 0.2,
  final_pct: 0.3,
  poc_now: 0.4,
  amount_before_vat_egp: 1000,
  deadline_pct: 0.2,
  raised_pct: 0.1,
  override_pct: null,
  override_note: null,
  target_hold: false,
  target_hold_note: null,
};
const row = (t: Line, extra = false) =>
  targetRow(t, {
    month: "2026-12-01",
    caseRef: "GS-77",
    streamLabel: "After Delivery",
    figures: pmTargetFigures(t),
    value: 1000,
    side: undefined,
    extra,
    actual: null,
  });

describe("a line of the Targets list (plan 055)", () => {
  it("carries the figures the list and the download show", () => {
    const r = row(base);
    expect(r).toMatchObject({
      id: "c1",
      caseRef: "GS-77",
      pm: "Mona",
      start: 0.2,
      target: 0.5,
      now: 0.4,
      invoiceEgp: 1000,
      late: true,
      contractorTarget: null,
      sideAgreements: 0,
      override: null,
      held: false,
    });
    expect(r.toAdd).toBeCloseTo(0.3);
    expect(r.targetEgp).toBeCloseTo(300);
    expect(r.achievedEgp).toBeCloseTo(200);
  });
  it("says how the figure came about", () => {
    expect(row(base).how).toBe("20.0% + 10.0%");
    expect(row({ ...base, raised_pct: -0.05 }).how).toBe("20.0% from the dates, brought down");
    expect(row({ ...base, raised_pct: 0 }).how).toBe("deadline");
    expect(row({ ...base, pm_names: null }).how).toBe("no PM: no target");
    expect(row({ ...base, pm_names: null }).pm).toBe("Unassigned");
    const held = row({ ...base, target_hold: true, target_hold_note: "client away" });
    expect([held.how, held.howTitle, held.held]).toEqual(["target held", "client away", true]);
    const over = row({ ...base, override_pct: 0.125, override_note: "agreed" });
    expect([over.how, over.howTitle, over.override]).toEqual(["overridden", "agreed", 12.5]);
    expect(row(base, true).how).toBe("no target");
  });
});

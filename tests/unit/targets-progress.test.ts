import { describe, expect, it } from "vitest";
import {
  contractorSideByCase,
  contractorTargetFigures,
  pmTargetFigures,
  hasPm,
  splitNames,
  totalFigures,
} from "@/features/targets/progress";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("a PM target row", () => {
  it("the target is the start plus what the month adds", () => {
    const f = pmTargetFigures({
      current_poc: 0.3,
      final_pct: 0.4,
      poc_now: 0.5,
      amount_before_vat_egp: 100000,
    });
    close(f.start, 0.3);
    close(f.target, 0.7);
    close(f.now, 0.5);
    close(f.diff, -0.2);
    close(f.targetEgp, 40000);
    close(f.achievedEgp, 20000);
    close(f.diffEgp, -20000);
  });
  it("above the target the difference is positive; the target never passes 100%", () => {
    const f = pmTargetFigures({
      current_poc: 0.8,
      final_pct: 0.5,
      poc_now: 1,
      amount_before_vat_egp: 1000,
    });
    close(f.target, 1);
    close(f.diff, 0);
    close(f.targetEgp, 200);
    close(f.achievedEgp, 200);
    const over = pmTargetFigures({
      current_poc: 0.2,
      final_pct: 0.1,
      poc_now: 0.6,
      amount_before_vat_egp: 1000,
    });
    close(over.diff, 0.3);
    close(over.diffEgp, 300);
  });
  it("with no figure since, now is the start and nothing is achieved", () => {
    const f = pmTargetFigures({
      current_poc: 0.25,
      final_pct: 0.25,
      poc_now: null,
      amount_before_vat_egp: 4000,
    });
    close(f.now, 0.25);
    close(f.achievedEgp, 0);
    close(f.diffEgp, -1000);
  });
});

describe("a contractor target row", () => {
  it("the target is the progress to reach, from the contractor's own invoices", () => {
    const f = contractorTargetFigures({
      current_poc: 0.2,
      final_pct: 0.6,
      progress_now: 0.5,
      value_egp: 50000,
    });
    close(f.target, 0.6);
    close(f.diff, -0.1);
    close(f.targetEgp, 20000);
    close(f.achievedEgp, 15000);
    close(f.diffEgp, -5000);
  });
  it("a target below the start asks for nothing", () => {
    const f = contractorTargetFigures({
      current_poc: 0.7,
      final_pct: 0.5,
      progress_now: 0.7,
      value_egp: 1000,
    });
    close(f.targetEgp, 0);
    close(f.diff, 0);
  });
});

describe("totals of the rows in view", () => {
  it("EGP adds up and progress is weighted by value", () => {
    const rows = [
      { current_poc: 0, final_pct: 0.5, poc_now: 0.5, amount_before_vat_egp: 1000 },
      { current_poc: 0.5, final_pct: 0.5, poc_now: 0.5, amount_before_vat_egp: 3000 },
    ].map((r) => ({ figures: pmTargetFigures(r), value: r.amount_before_vat_egp }));
    const t = totalFigures(rows);
    expect(t.rows).toBe(2);
    close(t.value, 4000);
    close(t.start!, 0.375);
    close(t.now!, 0.5);
    close(t.target!, 0.875);
    close(t.diff!, -0.375);
    close(t.targetEgp, 2000);
    close(t.achievedEgp, 500);
    close(t.diffEgp, -1500);
  });
  it("nothing in view gives no percentages and zero sums", () => {
    const t = totalFigures([]);
    expect(t.now).toBeNull();
    expect(t.diff).toBeNull();
    expect(t.targetEgp).toBe(0);
  });
  it("splits a list of PM names", () => {
    expect(splitNames("Nouran, Ahmed Ali ,")).toEqual(["Nouran", "Ahmed Ali"]);
    expect(splitNames(null)).toEqual([]);
    // a case nobody holds counts toward no PM's targets (plan 091)
    expect(hasPm({ pm_names: null })).toBe(false);
    expect(hasPm({ pm_names: " " })).toBe(false);
    expect(hasPm({ pm_names: "Nouran" })).toBe(true);
    expect(splitNames("Nouran / Ahmed Ali")).toEqual(["Nouran", "Ahmed Ali"]);
  });
});

describe("the contractors' side of a case", () => {
  it("rolls a case's agreements into one line, weighted by their value", () => {
    const side = contractorSideByCase([
      {
        case_id: "a",
        contractor: "RSC Golf",
        agreement_ref: "1455",
        current_poc: 0.2,
        final_pct: 0.6,
        progress_now: 0.5,
        value_egp: 3000,
      },
      {
        case_id: "a",
        contractor: "Maintenance",
        agreement_ref: "88",
        current_poc: 0,
        final_pct: 1,
        progress_now: 0.1,
        value_egp: 1000,
      },
      {
        case_id: "b",
        contractor: "Wahid",
        agreement_ref: null,
        current_poc: 0.3,
        final_pct: 0.3,
        progress_now: 0.4,
        value_egp: 0,
      },
      {
        case_id: null,
        contractor: "x",
        agreement_ref: null,
        current_poc: 0,
        final_pct: 1,
        progress_now: 0,
        value_egp: 1,
      },
    ]);
    expect(side.size).toBe(2);
    const a = side.get("a")!;
    expect(a.agreements).toBe(2);
    close(a.target, 0.7);
    close(a.now, 0.4);
    expect(a.detail).toBe(
      "RSC Golf (1455): target 60%, invoiced 50%\nMaintenance (88): target 100%, invoiced 10%",
    );
    // an agreement with no value still shows its own figures
    const b = side.get("b")!;
    close(b.target, 0.3);
    close(b.now, 0.4);
  });
});

describe("the admin's target forms", () => {
  it("a hold needs a note; a release does not", async () => {
    const { targetHoldSchema, recalculateSchema } = await import("@/features/targets/schema");
    const caseId = "7a333333-0000-4000-8000-0000000000a1";
    expect(targetHoldSchema.safeParse({ caseId, on: true, note: " " }).success).toBe(false);
    expect(targetHoldSchema.safeParse({ caseId, on: true, note: "Client asked" }).success).toBe(
      true,
    );
    expect(targetHoldSchema.safeParse({ caseId, on: false, note: "" }).success).toBe(true);
    // no PMs = everyone
    expect(recalculateSchema.safeParse({ month: "2026-12-01", pmIds: [] }).success).toBe(true);
    expect(recalculateSchema.safeParse({ month: "2026-12", pmIds: [] }).success).toBe(false);
    expect(recalculateSchema.safeParse({ month: "2026-12-01", pmIds: ["x"] }).success).toBe(false);
  });

  it("a case with no target counts what it gained as achieved", () => {
    const figures = pmTargetFigures({
      current_poc: 0,
      final_pct: 0,
      poc_now: 0.3,
      amount_before_vat_egp: 500000,
    });
    expect(figures.targetEgp).toBe(0);
    expect(figures.achievedEgp).toBe(150000);
    expect(figures.diffEgp).toBe(150000);
  });
});

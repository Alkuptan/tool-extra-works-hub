import { describe, expect, it } from "vitest";
import { beforeDeliveryVerdict, figuresForCase, unitFigures } from "@/features/newsletters/to-view";
import { finishCardLabel, thirdPanel } from "@/lib/newsletter/card-labels";
import { buildNewsletterView } from "@/lib/newsletter/view-model";
import type { QuotationRow } from "@/features/newsletter-units/queries";

function q(over: Partial<QuotationRow>): QuotationRow {
  return {
    id: "c1",
    unit_id: "u1",
    case_ref: "GS-1",
    quote_number: "100",
    invoice_number: "1",
    invoice_value: 100,
    scope_of_work: "Pool",
    progress: 0.4,
    planned_start_date: "2026-01-01",
    max_contractual_date: "2026-03-01",
    project_status: "In Progress",
    notes: null,
    include_in_newsletter: true,
    stream: "before_delivery",
    zone: "Cyan",
    client_name: null,
    client_email: null,
    assigned_pm: "A PM",
    bd_window_start: "2026-06-01",
    bd_expected_finish: "2026-12-01",
    contractual_delivery_date: "2027-01-01",
    bd_status: "on_track",
    ...over,
  };
}

describe("Before Delivery newsletters (docs/SPEC.md thing 17)", () => {
  it("uses the Before Delivery window and expected finish as start and finish", () => {
    const f = figuresForCase(q({}), "A PM", "before_delivery");
    expect(f.plannedStartDate?.getFullYear()).toBe(2026);
    expect(f.plannedStartDate?.getMonth()).toBe(5);
    expect(f.maxContractualDate?.getMonth()).toBe(11);
  });
  it("keeps planned start and Max Contractual for After Delivery", () => {
    const f = figuresForCase(q({ stream: "after_delivery" }), "A PM", "after_delivery");
    expect(f.plannedStartDate?.getMonth()).toBe(0);
    expect(f.maxContractualDate?.getMonth()).toBe(2);
  });
  it("the worst case's status speaks for the unit", () => {
    expect(beforeDeliveryVerdict([q({ bd_status: "ahead" }), q({ bd_status: "behind" })])).toBe(
      "BEHIND",
    );
    expect(beforeDeliveryVerdict([q({ bd_status: "on_track" }), q({ bd_status: "at_risk" })])).toBe(
      "AT RISK",
    );
    expect(beforeDeliveryVerdict([q({ bd_status: "not_due" }), q({ bd_status: "on_track" })])).toBe(
      "ON TRACK",
    );
    expect(beforeDeliveryVerdict([q({ bd_status: "hold" })])).toBe("BEHIND");
    expect(beforeDeliveryVerdict([q({ bd_status: null })])).toBeNull();
  });
  it("a unit whose ticked cases are all finished reads COMPLETED", () => {
    const unit = { delivery: "before_delivery" as const, assigned_pm: "A PM", poc_override: null };
    const done = unitFigures(
      unit,
      [q({ progress: 1, project_status: "Completed", bd_status: "completed" })],
      new Date(2026, 10, 12),
    );
    expect(done.verdict).toBe("COMPLETED");
    const open = unitFigures(unit, [q({ bd_status: "behind" })], new Date(2026, 10, 12));
    expect(open.verdict).toBe("BEHIND");
  });
  it("prints Expected Finish and the delivery date, and never a Gantt", () => {
    const view = buildNewsletterView({
      unit: { displayName: "Cyan 1", clientName: null },
      quotations: [figuresForCase(q({}), "A PM", "before_delivery")],
      ganttRows: [
        {
          label: "x",
          activities: [
            {
              name: "a",
              start: new Date(2026, 0, 1),
              finish: new Date(2026, 1, 1),
              tone: "normal",
            },
          ],
        },
      ],
      footerLabel: "Weekly",
      footerDate: new Date(2026, 10, 12),
      beforeDelivery: { contractualDelivery: new Date(2027, 0, 1), verdict: "AT RISK" },
    });
    expect(view.ganttRows).toHaveLength(0);
    expect(view.verdict).toBe("AT RISK");
    // a newsletter put on hold says so on the page, whatever the schedule says
    const held = buildNewsletterView({
      unit: { displayName: "Cyan 1", clientName: null, onHold: true },
      quotations: [figuresForCase(q({}), "A PM", "before_delivery")],
      footerLabel: "Weekly",
      footerDate: new Date(2026, 10, 12),
      beforeDelivery: { contractualDelivery: new Date(2027, 0, 1), verdict: "AT RISK" },
    });
    expect(held.verdict).toBe("ON HOLD");
    const heldAfterDelivery = buildNewsletterView({
      unit: { displayName: "Cyan 1", clientName: null, onHold: true },
      quotations: [figuresForCase(q({}), "A PM", "after_delivery")],
      footerLabel: "Weekly",
      footerDate: new Date(2026, 10, 12),
    });
    expect(heldAfterDelivery.verdict).toBe("ON HOLD");
    expect(finishCardLabel(view)).toBe("Expected Finish");
    expect(thirdPanel(view).heading).toBe("Delivery");
    expect(thirdPanel(view).value).toBe("1");
  });
  it("After Delivery keeps Finish Date and Duration", () => {
    const view = { beforeDelivery: null, durationDays: 59 };
    expect(finishCardLabel(view)).toBe("Finish Date");
    expect(thirdPanel(view)).toEqual({ heading: "Duration", value: "59", unit: "Calendar Days" });
  });
});

describe("live newsletters are dated today in El Gouna", () => {
  it("uses the Cairo calendar day, not the server's", async () => {
    const { newsletterToday } = await import("@/lib/newsletter/dates");
    // 23:30 UTC on 11 Nov is already 12 Nov in Cairo (UTC+2).
    const d = newsletterToday(new Date(Date.UTC(2026, 10, 11, 23, 30)));
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 10, 12]);
  });
});

describe("concern points", () => {
  it("each point starts with a capital letter, however it was typed", async () => {
    const { capitaliseConcern } = await import("@/lib/newsletter/area-of-concern");
    expect(capitaliseConcern("waiting for the client's tiles")).toBe(
      "Waiting for the client's tiles",
    );
    expect(capitaliseConcern("  pending approval ")).toBe("Pending approval");
    expect(capitaliseConcern("Already fine")).toBe("Already fine");
    expect(capitaliseConcern("- access blocked")).toBe("- Access blocked");
    expect(capitaliseConcern("3 days lost to rain")).toBe("3 days lost to rain");
    expect(capitaliseConcern("")).toBe("");
    const view = buildNewsletterView({
      unit: {
        displayName: "Cyan 1",
        clientName: null,
        concernsOverride: ["client to choose the paint", "  ", "delivery of pumps delayed"],
      },
      quotations: [],
      footerLabel: "Weekly",
      footerDate: new Date(2026, 10, 12),
    });
    expect(view.concerns).toEqual(["Client to choose the paint", "Delivery of pumps delayed"]);
  });
});

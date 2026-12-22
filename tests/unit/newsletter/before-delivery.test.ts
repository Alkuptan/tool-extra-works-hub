import { describe, expect, it } from "vitest";
import { beforeDeliveryVerdict, figuresForCase, unitFigures } from "@/features/newsletters/to-view";
import { finishCardLabel, thirdPanel } from "@/lib/newsletter/card-labels";
import { buildNewsletterView } from "@/lib/newsletter/view-model";
import {
  BD_FOOTER_LABEL,
  deliveryDateLine,
  formatQuotationAmount,
  isMonthlyPage,
  monthlyFinishDate,
  monthlyLeftBoxes,
  scheduleMarker,
} from "@/lib/newsletter/before-delivery";
import { layoutGantt } from "@/lib/newsletter/gantt-geometry";
import { deserialiseNewsletter, serialiseNewsletter } from "@/lib/newsletter/snapshot";
import { DEFAULT_THEME } from "@/lib/newsletter/theme";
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
    amount_usd: null,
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

describe("the monthly Before Delivery page (plan 064)", () => {
  const rows = [
    {
      label: "Pool",
      activities: [
        {
          name: "Concrete",
          start: new Date(2026, 5, 10),
          finish: new Date(2026, 8, 20),
          tone: "normal" as const,
        },
      ],
    },
  ];
  const build = (bd: { monthly?: boolean; amountUsd?: number | null }) =>
    buildNewsletterView({
      unit: { displayName: "AH 34", clientName: null },
      quotations: [figuresForCase(q({}), "A PM", "before_delivery")],
      ganttRows: rows,
      footerLabel: BD_FOOTER_LABEL,
      footerDate: new Date(2026, 6, 1),
      beforeDelivery: { contractualDelivery: new Date(2027, 0, 20), verdict: "ON TRACK", ...bd },
    });

  it("keeps its time schedule; a newsletter frozen before it has none", () => {
    expect(build({ monthly: true }).ganttRows).toHaveLength(1);
    expect(build({}).ganttRows).toHaveLength(0);
    expect(isMonthlyPage(build({}))).toBe(false);
  });

  it("prints dollars when every ticked case was invoiced in dollars, else LE", () => {
    expect(formatQuotationAmount(build({ monthly: true, amountUsd: 122263 }))).toBe("122,263 $");
    expect(formatQuotationAmount(build({ monthly: true, amountUsd: null }))).toBe("100 LE");
    expect(formatQuotationAmount(build({ amountUsd: 122263 }))).toBe("100 LE");
  });

  it("writes the delivery date as in the owner's example and marks it on the schedule", () => {
    const view = build({ monthly: true });
    expect(deliveryDateLine(view)).toBe("January 20, 2027");
    const marker = scheduleMarker(view);
    expect(marker.label).toBe("Unit Handing Over");
    const chart = layoutGantt(view.ganttRows, 806, 208, undefined, undefined, marker.date);
    expect(chart?.markerX).toBeGreaterThan(chart!.rows[0]!.activities[0]!.barX);
    // the ruler is stretched to reach the delivery month
    expect(chart?.columns.some((c) => c.label === "Jan" && c.year === 2027)).toBe(true);
    expect(layoutGantt(view.ganttRows, 806)?.markerX).toBeNull();
  });

  it("survives being frozen and read back", () => {
    const view = build({ monthly: true, amountUsd: 5000 });
    const back = deserialiseNewsletter(serialiseNewsletter(view, DEFAULT_THEME));
    expect(back?.view.beforeDelivery).toMatchObject({ monthly: true, amountUsd: 5000 });
    expect(back?.view.ganttRows).toHaveLength(1);
  });

  it("the Planned Finish card carries the unit's delivery date, not the cases' own finish", () => {
    const view = build({ monthly: true });
    expect(monthlyFinishDate(view)).toEqual(new Date(2027, 0, 20));
    expect(view.finishDate).not.toEqual(monthlyFinishDate(view));
    expect(
      monthlyFinishDate(
        buildNewsletterView({
          unit: { displayName: "AH 34", clientName: null },
          quotations: [figuresForCase(q({}), "A PM", "before_delivery")],
          ganttRows: rows,
          footerLabel: BD_FOOTER_LABEL,
          footerDate: new Date(2026, 6, 1),
          beforeDelivery: { contractualDelivery: null, verdict: null, monthly: true },
        }),
      ),
    ).toBeNull();
  });

  it("the progress figure sits under the clock, apart from it, inside its box", () => {
    for (const bottom of [410, 470, 560]) {
      const { dial } = monthlyLeftBoxes({
        colA: { x: 20, width: 110 },
        colB: { x: 140, width: 110 },
        cardRow: { y: 180, height: 60 },
        statusRow: { y: 248, height: 30 },
        metricsRow: { y: 300, height: 120 },
        bottom,
      } as Parameters<typeof monthlyLeftBoxes>[0]);
      const artBottom = dial.artTop + 86 * dial.scale;
      expect(dial.figureTop).toBeGreaterThan(artBottom);
      expect(dial.figureTop + dial.figureHeight).toBeLessThanOrEqual(dial.height - 26);
      expect(dial.artLeft).toBeGreaterThanOrEqual(0);
    }
  });
});

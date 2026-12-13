import { describe, expect, it } from "vitest";
import {
  NEWSLETTER_EVERY_DAYS,
  isMonthlyNewsletter,
  newsletterDue,
  sentDay,
} from "@/lib/newsletter/due";

describe("the bi-weekly newsletter", () => {
  it("is every 14 days", () => {
    expect(NEWSLETTER_EVERY_DAYS).toBe(14);
  });
  it("is due now when none was ever sent", () => {
    expect(newsletterDue(null, "2026-12-06")).toEqual({
      dueOn: null,
      isDue: true,
      daysWaiting: null,
    });
  });
  it("is due 14 days after the latest one sent, counted from that day", () => {
    const sent = "2026-11-22T09:30:00+00:00";
    expect(newsletterDue(sent, "2026-12-05")).toEqual({
      dueOn: "2026-12-06",
      isDue: false,
      daysWaiting: null,
    });
    expect(newsletterDue(sent, "2026-12-06")).toEqual({
      dueOn: "2026-12-06",
      isDue: true,
      daysWaiting: 0,
    });
    expect(newsletterDue(sent, "2026-12-11").daysWaiting).toBe(5);
  });
  it("counts the day in Cairo, so a send late in the evening is that day", () => {
    // 22:30 UTC is 00:30 the next day in Cairo
    expect(sentDay("2026-11-22T22:30:00+00:00")).toBe("2026-11-23");
    expect(newsletterDue("2026-11-22T22:30:00+00:00", "2026-12-06").isDue).toBe(false);
  });
  it("a Before Delivery newsletter is due a month after the last one", () => {
    const sent = "2026-11-22T10:00:00+02:00";
    expect(newsletterDue(sent, "2026-12-06", true).isDue).toBe(false);
    expect(newsletterDue(sent, "2026-12-21", true)).toEqual({
      dueOn: "2026-12-22",
      isDue: false,
      daysWaiting: null,
    });
    expect(newsletterDue(sent, "2026-12-25", true)).toMatchObject({ isDue: true, daysWaiting: 3 });
    // sent on the 31st: due on the last day of a shorter month
    expect(newsletterDue("2027-01-31T10:00:00+02:00", "2027-02-01", true).dueOn).toBe("2027-02-28");
    // December into January
    expect(newsletterDue("2026-12-15T10:00:00+02:00", "2026-12-20", true).dueOn).toBe("2027-01-15");
    expect(newsletterDue(null, "2026-12-06", true).isDue).toBe(true);
    expect(isMonthlyNewsletter("before_delivery")).toBe(true);
    expect(isMonthlyNewsletter("after_delivery")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  ATTENTION_CHECKS,
  actionHref,
  attentionFor,
  checksOwnedBy,
  sortIntoLists,
  type AttentionCase,
} from "@/features/attention/checks";

const today = "2026-11-16";
const complete: AttentionCase = {
  id: "1",
  case_ref: "GS-1",
  unit_code: "CY-1",
  quotation_id: 1,
  stream: "after_delivery",
  scope_of_work: "Pergola",
  service: null,
  status: "in_progress",
  pm_names: "Nouran",
  client_email: "client@x.test",
  contractual_duration_days: 90,
  duration_days: 60,
  invoice_paid_on: "2026-09-01",
  amount_before_vat_egp: 1000,
  poc_current: 0.4,
  poc_week_start: "2026-11-07",
  schedule_status: "on_schedule",
  max_contractual: "2027-01-01",
  placeholder_invoice_number: false,
};

describe("what a case still needs", () => {
  it("a complete, up-to-date case needs nothing", () => {
    expect(attentionFor(complete, today)).toEqual([]);
  });
  it("finds each gap", () => {
    expect(attentionFor({ ...complete, pm_names: null }, today)).toEqual(["no_pm"]);
    expect(attentionFor({ ...complete, stream: null }, today)).toEqual(["not_set_up"]);
    expect(attentionFor({ ...complete, scope_of_work: " " }, today)).toEqual(["not_set_up"]);
    expect(attentionFor({ ...complete, contractual_duration_days: null }, today)).toEqual([
      "no_contractual_duration",
    ]);
    expect(attentionFor({ ...complete, duration_days: 0 }, today)).toEqual(["no_planned_duration"]);
    expect(attentionFor({ ...complete, client_email: "" }, today)).toEqual(["no_client_email"]);
    expect(attentionFor({ ...complete, invoice_paid_on: null }, today)).toEqual(["no_paid_date"]);
    expect(attentionFor({ ...complete, placeholder_invoice_number: true }, today)).toEqual([
      "placeholder",
    ]);
  });
  it("asks no planned duration or paid date of a Before Delivery case", () => {
    const bd = { ...complete, stream: "before_delivery" };
    expect(attentionFor({ ...bd, duration_days: null }, today)).toEqual([]);
    expect(attentionFor({ ...bd, invoice_paid_on: null }, today)).toEqual([]);
    expect(attentionFor({ ...bd, contractual_duration_days: null }, today)).toEqual([
      "no_contractual_duration",
    ]);
  });
  it("opens a row where its action is done", () => {
    const c = { id: "abc", case_ref: "GS-1 2" };
    expect(actionHref("welcome_email_due", c, true)).toBe("/cases/abc?tab=emails");
    expect(actionHref("handover_email_due", c, false)).toBe("/cases/abc?tab=emails");
    expect(actionHref("at_100", c, true)).toBe("/cases/abc?tab=emails");
    expect(actionHref("stale_progress", c, true)).toBe("/my-cases?q=GS-1%202");
    expect(actionHref("stale_progress", c, false)).toBe("/cases/abc?tab=updates");
    expect(actionHref("no_pm", c, false)).toBe("/cases/abc");
  });
  it("progress is stale after 30 days, only while in progress", () => {
    expect(attentionFor({ ...complete, poc_week_start: "2026-10-17" }, today)).toEqual([]);
    expect(attentionFor({ ...complete, poc_week_start: "2026-10-10" }, today)).toEqual([
      "stale_progress",
    ]);
    expect(attentionFor({ ...complete, poc_week_start: null }, today)).toEqual(["stale_progress"]);
    expect(
      attentionFor(
        { ...complete, status: "not_started", poc_current: 0, poc_week_start: null },
        today,
      ),
    ).toEqual([]);
    expect(
      attentionFor({ ...complete, status: "hold", poc_week_start: "2026-01-01" }, today),
    ).toEqual([]);
  });
  it("past the contractual finish, and at 100% without the handover", () => {
    expect(attentionFor({ ...complete, schedule_status: "delayed" }, today)).toEqual(["delayed"]);
    expect(
      attentionFor({ ...complete, poc_current: 1, schedule_status: "delayed" }, today),
    ).toEqual(["at_100"]);
  });
  it("sorts cases into every list they belong to", () => {
    const lists = sortIntoLists(
      [complete, { ...complete, id: "2", pm_names: null, client_email: null }],
      today,
    );
    const count = (key: string) => lists.find((l) => l.key === key)?.cases.length;
    expect(count("no_pm")).toBe(1);
    expect(count("no_client_email")).toBe(1);
    expect(count("delayed")).toBe(0);
    expect(lists).toHaveLength(13);
  });
  it("emails to send and requests to decide are due actions too", () => {
    expect(attentionFor({ ...complete, emails_due: ["welcome"] }, today)).toEqual([
      "welcome_email_due",
    ]);
    expect(attentionFor({ ...complete, poc_current: 1, emails_due: ["handover"] }, today)).toEqual([
      "at_100",
      "handover_email_due",
    ]);
    expect(attentionFor({ ...complete, request_waiting: true }, today)).toEqual([
      "request_waiting",
    ]);
  });
  it("every action is either the PM's move or the admin's", () => {
    const pm = checksOwnedBy("pm").map((c) => c.key);
    const admin = checksOwnedBy("admin").map((c) => c.key);
    expect(pm).toEqual([
      "stale_progress",
      "delayed",
      "at_100",
      "welcome_email_due",
      "handover_email_due",
    ]);
    expect(admin).toContain("no_pm");
    expect(admin).toContain("request_waiting");
    expect(pm.length + admin.length).toBe(ATTENTION_CHECKS.length);
  });
});

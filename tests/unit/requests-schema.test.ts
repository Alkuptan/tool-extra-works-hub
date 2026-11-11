import { describe, expect, it } from "vitest";
import { PM_STATUSES } from "@/features/cases/labels";
import {
  adminChangeSchema,
  decideRequestSchema,
  requestChangeSchema,
} from "@/features/requests/schema";

const caseId = "33333333-0000-4000-8000-000000000001";

describe("a PM's request", () => {
  it("for a new finish needs which finish and the date", () => {
    const base = { caseId, kind: "finish_date", reason: "Tiles arrived late" };
    expect(
      requestChangeSchema.safeParse({ ...base, finish: "planned", newDate: "2026-06-01" }).success,
    ).toBe(true);
    expect(requestChangeSchema.safeParse({ ...base, finish: "planned" }).success).toBe(false);
    expect(requestChangeSchema.safeParse({ ...base, newDate: "2026-06-01" }).success).toBe(false);
  });
  it("cannot ask for 'none' — that is for the admin's hold choice", () => {
    expect(
      requestChangeSchema.safeParse({
        caseId,
        kind: "finish_date",
        finish: "none",
        newDate: "2026-06-01",
        reason: "x y z",
      }).success,
    ).toBe(false);
  });
  it("for a hold or to resume needs only a reason", () => {
    expect(
      requestChangeSchema.safeParse({ caseId, kind: "hold", reason: "Client abroad" }).success,
    ).toBe(true);
    expect(requestChangeSchema.safeParse({ caseId, kind: "resume", reason: "" }).success).toBe(
      false,
    );
  });
});

describe("the admin's decision", () => {
  it("always needs a note", () => {
    const base = { requestId: caseId, approve: true };
    expect(decideRequestSchema.safeParse({ ...base, note: "Agreed" }).success).toBe(true);
    expect(decideRequestSchema.safeParse({ ...base, note: "  " }).success).toBe(false);
  });
  it("accepts which dates a hold moves, including none", () => {
    expect(
      decideRequestSchema.safeParse({
        requestId: caseId,
        approve: true,
        finish: "none",
        note: "Internal",
      }).success,
    ).toBe(true);
  });
});

describe("the admin's direct change", () => {
  it("putting on hold needs which dates it moves", () => {
    expect(adminChangeSchema.safeParse({ caseId, kind: "hold", note: "Strike" }).success).toBe(
      false,
    );
    expect(
      adminChangeSchema.safeParse({ caseId, kind: "hold", finish: "both", note: "Strike" }).success,
    ).toBe(true);
  });
  it("a finish change needs a real finish and a date", () => {
    expect(
      adminChangeSchema.safeParse({
        caseId,
        kind: "finish_date",
        finish: "none",
        newDate: "2026-06-01",
        note: "x y z",
      }).success,
    ).toBe(false);
    expect(
      adminChangeSchema.safeParse({
        caseId,
        kind: "finish_date",
        finish: "both",
        newDate: "2026-06-01",
        note: "Scope cut",
      }).success,
    ).toBe(true);
  });
});

describe("the status box", () => {
  it("no longer offers Hold to a PM", () => {
    expect(PM_STATUSES).not.toContain("hold");
  });
});

import { describe, expect, it } from "vitest";
import { NAV_ITEMS } from "@/components/shell/nav-config";
import {
  AREA_LABELS,
  KIND_LABELS,
  fieldLabel,
  looksRevertable,
  moveLabel,
  valueLabel,
} from "@/features/activity/labels";
import { canRevertChange, canSeeActivity } from "@/features/activity/permissions";
import {
  ACTIVITY_KINDS,
  activityFiltersSchema,
  revertChangeSchema,
} from "@/features/activity/schema";

const admin = { role: "admin", is_active: true } as const;
const pm = { role: "project_manager", is_active: true } as const;
const viewer = { role: "member", is_active: true } as const;

describe("who may use the activity log", () => {
  it("only an active admin reads it and reverts", () => {
    expect(canSeeActivity(admin)).toBe(true);
    expect(canRevertChange(admin)).toBe(true);
    for (const other of [pm, viewer, { ...admin, is_active: false }]) {
      expect(canSeeActivity(other)).toBe(false);
      expect(canRevertChange(other)).toBe(false);
    }
  });
  it("is in the admin's menu only", () => {
    expect(NAV_ITEMS.find((n) => n.href === "/activity")?.roles).toEqual(["admin"]);
  });
});

describe("the filters", () => {
  it("reads what the address bar gives and drops what it cannot read", () => {
    const ok = activityFiltersSchema.parse({
      from: "2026-11-01",
      to: "2026-11-16",
      kind: "change",
      q: "  M4-12 ",
      page: "3",
    });
    expect(ok).toMatchObject({ from: "2026-11-01", kind: "change", q: "M4-12", page: 3 });
    const bad = activityFiltersSchema.parse({
      from: "yesterday",
      person: "someone",
      kind: "everything",
      q: "",
      page: "-4",
    });
    expect(bad).toEqual({ page: 1 });
  });
  it("every kind has a name", () => {
    for (const kind of ACTIVITY_KINDS) expect(KIND_LABELS[kind].length).toBeGreaterThan(3);
  });
});

describe("a revert", () => {
  const changeId = "0b8f5a52-6f5e-4c0e-9f43-1f2d6f1f0a11";
  it("needs the change and a note of at least three letters", () => {
    expect(revertChangeSchema.safeParse({ changeId, note: "typed by mistake" }).success).toBe(true);
    expect(revertChangeSchema.safeParse({ changeId, note: " a " }).success).toBe(false);
    expect(revertChangeSchema.safeParse({ changeId: "x", note: "typed by mistake" }).success).toBe(
      false,
    );
  });
  const change = {
    id: "a",
    table_name: "cases",
    field: "duration_days",
    old_value: "60",
    new_value: "90",
  };
  it("is offered on a plain field change that was not reverted yet", () => {
    expect(looksRevertable(change, new Set())).toBe(true);
    expect(
      looksRevertable(
        { ...change, table_name: "case_financials", field: "dry_cost_egp" },
        new Set(),
      ),
    ).toBe(true);
    expect(looksRevertable(change, new Set(["a"]))).toBe(false);
  });
  it("is not offered where another screen has its own undo", () => {
    for (const field of ["pm", "created", "category", "fee_type"]) {
      expect(looksRevertable({ ...change, field }, new Set())).toBe(false);
    }
    expect(
      looksRevertable(
        { ...change, field: "status", old_value: "in_progress", new_value: "hold" },
        new Set(),
      ),
    ).toBe(false);
    expect(
      looksRevertable(
        { ...change, field: "status", old_value: "not_started", new_value: "in_progress" },
        new Set(),
      ),
    ).toBe(true);
    expect(looksRevertable({ ...change, table_name: "case_log" }, new Set())).toBe(false);
  });
});

describe("how an entry reads", () => {
  it("names fields and values the way the screens do", () => {
    expect(fieldLabel("duration_days")).toBe("duration (days)");
    expect(fieldLabel("leader_email")).toBe("leader email");
    expect(fieldLabel("(removed)")).toBe("removed");
    expect(valueLabel("poc", "0.4")).toBe("40%");
    expect(valueLabel("status", "in_progress")).toBe("In progress");
    expect(valueLabel("duration_days", null)).toBe("empty");
    expect(valueLabel("scope_of_work", "x".repeat(300)).length).toBe(141);
  });
  it("shows one side only for something added or removed", () => {
    expect(moveLabel("(added)", null, "Team 1")).toBe("Team 1");
    expect(moveLabel("(removed)", "Team 1", null)).toBe("Team 1");
    expect(moveLabel("duration_days", null, "40")).toBe("empty → 40");
    expect(moveLabel("poc", null, null)).toBe("");
  });
  it("names where each kind of record lives", () => {
    for (const area of [
      "cases",
      "units",
      "teams",
      "monthly_finance",
      "mail_settings",
      "profiles",
    ]) {
      expect(AREA_LABELS[area]).toBeTruthy();
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  canAssign,
  canCreateCase,
  canEditCase,
  canSetHold,
  canImport,
  canLowerPoc,
  canRecordPoc,
  canSeeMargin,
  seesAllCases,
} from "@/features/cases/permissions";
import { isPmLocked } from "@/features/cases/labels";

// One positive and one negative case per row of the role table in docs/SPEC.md.
// The database enforces the same rules: supabase/tests/register_rules.test.sql.
const admin = { role: "admin", is_active: true } as const;
const pm = { role: "project_manager", is_active: true } as const;
const viewer = { role: "member", is_active: true } as const;
const inactiveAdmin = { role: "admin", is_active: false } as const;

describe("who sees what", () => {
  it("admins and viewers see every case; a PM does not", () => {
    expect(seesAllCases(admin)).toBe(true);
    expect(seesAllCases(viewer)).toBe(true);
    expect(seesAllCases(pm)).toBe(false);
  });
  it("margin and dry cost are for admins only", () => {
    expect(canSeeMargin(admin)).toBe(true);
    expect(canSeeMargin(pm)).toBe(false);
    expect(canSeeMargin(viewer)).toBe(false);
  });
  it("a deactivated admin gets nothing", () => {
    expect(seesAllCases(inactiveAdmin)).toBe(false);
    expect(canSeeMargin(inactiveAdmin)).toBe(false);
    expect(canAssign(inactiveAdmin)).toBe(false);
  });
});

describe("progress", () => {
  it("a PM records progress only on a case they hold", () => {
    expect(canRecordPoc(pm, true)).toBe(true);
    expect(canRecordPoc(pm, false)).toBe(false);
  });
  it("an admin records progress on any case; a viewer on none", () => {
    expect(canRecordPoc(admin, false)).toBe(true);
    // a legacy case is the admin's alone, even for the PM who holds it
    expect(canRecordPoc(pm, true, true)).toBe(false);
    expect(canEditCase(pm, true, true)).toBe(false);
    expect(canRecordPoc(admin, false, true)).toBe(true);
    expect(canEditCase(admin, false, true)).toBe(true);
    expect(canRecordPoc(viewer, true)).toBe(false);
  });
  it("an admin and a project manager may lower a figure, a viewer never", () => {
    expect(canLowerPoc(admin)).toBe(true);
    expect(canLowerPoc(pm)).toBe(true);
    expect(canLowerPoc(viewer)).toBe(false);
  });
});

describe("editing, assigning, importing", () => {
  it("a PM edits their own case only", () => {
    expect(canEditCase(pm, true)).toBe(true);
    expect(canEditCase(pm, false)).toBe(false);
    expect(canEditCase(viewer, true)).toBe(false);
  });
  it("an admin assigns; a PM only when they lead a team; a viewer never", () => {
    expect(canAssign(admin)).toBe(true);
    expect(canAssign(pm)).toBe(false);
    expect(canAssign(pm, true)).toBe(true);
    expect(canAssign(viewer, true)).toBe(false);
    expect(canAssign({ ...pm, is_active: false }, true)).toBe(false);
    expect(canImport(admin)).toBe(true);
    expect(canImport(viewer)).toBe(false);
  });
});

describe("locked PM", () => {
  it("warns for completed, cancelled, or more than half done", () => {
    expect(isPmLocked("completed", 1)).toBe(true);
    expect(isPmLocked("cancelled", 0)).toBe(true);
    expect(isPmLocked("in_progress", 0.51)).toBe(true);
  });
  it("does not warn at exactly half or below", () => {
    expect(isPmLocked("in_progress", 0.5)).toBe(false);
    expect(isPmLocked("not_started", null)).toBe(false);
  });
});

describe("adding a case by hand", () => {
  const base = { is_active: true } as const;
  it("is for admins only", () => {
    expect(canCreateCase({ ...base, role: "admin" })).toBe(true);
    expect(canCreateCase({ ...base, role: "project_manager" })).toBe(false);
    expect(canCreateCase({ ...base, role: "member" })).toBe(false);
    expect(canCreateCase({ role: "admin", is_active: false })).toBe(false);
  });
});

describe("sequence of works", () => {
  it("only an admin links two cases or removes the link", async () => {
    const { canSetSequence } = await import("@/features/cases/permissions");
    expect(canSetSequence(admin)).toBe(true);
    expect(canSetSequence(pm)).toBe(false);
    expect(canSetSequence(viewer)).toBe(false);
    expect(canSetSequence({ role: "admin", is_active: false })).toBe(false);
  });
});

describe("a PM's own hold (plan 038)", () => {
  it("is for the PM who holds the case", () => {
    expect(canSetHold(pm, true)).toBe(true);
    // a team leader reading a team mate's case does not hold it
    expect(canSetHold(pm, false)).toBe(false);
  });
  it("is not for a legacy case, a viewer, or through this path the admin", () => {
    expect(canSetHold(pm, true, true)).toBe(false);
    expect(canSetHold(viewer, true)).toBe(false);
    expect(canSetHold(admin, true)).toBe(false);
  });
});

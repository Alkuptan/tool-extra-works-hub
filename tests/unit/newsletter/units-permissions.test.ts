import { PATCHES, setPatchSchema, setUnitHoldSchema } from "@/features/newsletter-units/schema";
import { describe, expect, it } from "vitest";
import {
  canHoldUnit,
  canExportUnit,
  canManageNewsletters,
  canReadUnit,
  canWriteUnit,
} from "@/features/newsletter-units/permissions";

const admin = { role: "admin" as const, is_active: true };
const pm = { role: "project_manager" as const, is_active: true };
const viewer = { role: "member" as const, is_active: true };
const inactive = { role: "admin" as const, is_active: false };
const mine = { mine: true };
const theirs = { mine: false };

describe("newsletter permissions (docs/SPEC.md role table, migration 0017)", () => {
  it("admins read, change and export every unit", () => {
    expect(canReadUnit(admin, theirs)).toBe(true);
    expect(canWriteUnit(admin, theirs)).toBe(true);
    expect(canExportUnit(admin, theirs)).toBe(true);
  });
  it("a PM reads, changes and exports their own units only", () => {
    expect(canWriteUnit(pm, mine)).toBe(true);
    expect(canExportUnit(pm, mine)).toBe(true);
    expect(canReadUnit(pm, theirs)).toBe(false);
    expect(canWriteUnit(pm, theirs)).toBe(false);
  });
  it("a viewer reads and exports everything and changes nothing", () => {
    expect(canReadUnit(viewer, theirs)).toBe(true);
    expect(canExportUnit(viewer, theirs)).toBe(true);
    expect(canWriteUnit(viewer, theirs)).toBe(false);
  });
  it("designs, email wording and storage are admin only", () => {
    expect(canManageNewsletters(admin)).toBe(true);
    for (const user of [pm, viewer, inactive]) {
      expect(canManageNewsletters(user)).toBe(false);
    }
  });
  it("an admin or a PM can put a unit's newsletter on hold; a viewer cannot", () => {
    expect(canHoldUnit(admin)).toBe(true);
    expect(canHoldUnit(pm)).toBe(true);
    expect(canHoldUnit(viewer)).toBe(false);
    expect(canHoldUnit(inactive)).toBe(false);
  });
  it("an inactive account can do nothing", () => {
    expect(canReadUnit(inactive, mine)).toBe(false);
    expect(canWriteUnit(inactive, mine)).toBe(false);
  });
});

describe("patches and hold", () => {
  const unitId = "33333333-0000-4000-8000-000000000001";
  it("there are exactly two patches, or none", () => {
    expect([...PATCHES]).toEqual(["Patch 1", "Patch 2"]);
    expect(setPatchSchema.safeParse({ unitId, patch: "Patch 2" }).success).toBe(true);
    expect(setPatchSchema.safeParse({ unitId, patch: null }).success).toBe(true);
    expect(setPatchSchema.safeParse({ unitId, patch: "Patch 3" }).success).toBe(false);
  });
  it("a hold needs a reason; taking it off does not", () => {
    expect(setUnitHoldSchema.safeParse({ unitId, hold: true, reason: "Client away" }).success).toBe(
      true,
    );
    expect(setUnitHoldSchema.safeParse({ unitId, hold: true, reason: " " }).success).toBe(false);
    expect(setUnitHoldSchema.safeParse({ unitId, hold: false, reason: "" }).success).toBe(true);
  });
});

describe("removing several photos at once", () => {
  it("needs the unit and at least one photo", async () => {
    const { deletePhotosSchema } = await import("@/features/newsletter-photos/schema");
    const unitId = "33333333-0000-4000-8000-000000000001";
    const photo = "44444444-0000-4000-8000-000000000001";
    expect(deletePhotosSchema.safeParse({ unitId, photoIds: [photo] }).success).toBe(true);
    expect(deletePhotosSchema.safeParse({ unitId, photoIds: [] }).success).toBe(false);
    expect(deletePhotosSchema.safeParse({ unitId, photoIds: ["x"] }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { NAV_ITEMS } from "@/components/shell/nav-config";
import { GUIDES } from "@/features/help/guides";
import { ATTENTION_CHECKS } from "@/features/attention/checks";
import { FULL_COPY_TABLES, WORKBOOK_TABLES } from "@/features/data-feeds/workbook";

describe("the help guides", () => {
  it("every role has a guide with steps", () => {
    for (const role of ["project_manager", "admin", "member"] as const) {
      expect(GUIDES[role].sections.length).toBeGreaterThan(2);
      for (const section of GUIDES[role].sections) expect(section.steps.length).toBeGreaterThan(0);
    }
  });
  it("only point at screens that are in the menu for that role", () => {
    for (const guide of Object.values(GUIDES)) {
      for (const section of guide.sections) {
        if (!section.where) continue;
        const top = `/${section.where.href.split("/")[1]}`;
        // a screen can be in the menu under a different name per role
        const items = NAV_ITEMS.filter((n) => n.href === top || n.href === section.where!.href);
        expect(items.length, `${guide.role}: ${section.where.href}`).toBeGreaterThan(0);
        expect(
          items.some((item) => !item.roles || item.roles.includes(guide.role)),
          `${guide.role}: ${top}`,
        ).toBe(true);
      }
    }
  });
  it("Help and Due actions are in everyone's menu", () => {
    for (const href of ["/help", "/attention"]) {
      expect(NAV_ITEMS.find((n) => n.href === href)?.roles).toBeUndefined();
    }
  });
});

describe("lists of things", () => {
  it("each attention check has a reason and a way to fix it", () => {
    for (const check of ATTENTION_CHECKS) {
      expect(check.why.length).toBeGreaterThan(10);
      expect(check.fix.length).toBeGreaterThan(10);
    }
  });
  it("the full copy has its own sheets, none clashing with the feed's", () => {
    const names = [...WORKBOOK_TABLES, ...FULL_COPY_TABLES].map(([, sheet]) => sheet);
    expect(new Set(names).size).toBe(names.length);
    // Excel refuses sheet names over 31 characters
    for (const name of names) expect(name.length).toBeLessThanOrEqual(31);
  });
});

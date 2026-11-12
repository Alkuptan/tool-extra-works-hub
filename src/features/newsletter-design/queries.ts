import "server-only";

/**
 * Reads for the Design screen.
 */

import { createClient } from "@/lib/supabase/server";
import { listUnits, unitNames } from "@/features/newsletter-units/queries";
import type { ThemeOverrides, TemplateKind } from "@/lib/newsletter/theme";

/** The three master designs, keyed by kind. */
export async function getTemplateOverrides(): Promise<Record<TemplateKind, ThemeOverrides>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("newsletter_templates").select("kind, overrides");
  if (error) throw error;

  // Migration 0010 creates all three, so this is belt and braces rather than a
  // real fallback — but a missing row must never break every newsletter.
  const byKind: Record<TemplateKind, ThemeOverrides> = {
    timeline: {},
    photos: {},
    before_delivery: {},
  };
  for (const row of data ?? []) {
    byKind[row.kind] = (row.overrides as ThemeOverrides) ?? {};
  }
  return byKind;
}

/** One master, for the editor. */
export async function getTemplateOverride(kind: TemplateKind): Promise<ThemeOverrides> {
  return (await getTemplateOverrides())[kind];
}

export interface UnitWithOwnDesign {
  id: string;
  displayName: string;
  unitCode: string;
}

/**
 * Units that differ from their master.
 *
 * Listed on the Design screen so a one-off tweak made months ago cannot quietly
 * haunt the programme (docs/SPEC.md, rule 5).
 */
export async function unitsWithOwnDesign(): Promise<UnitWithOwnDesign[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("newsletter_units")
    .select("unit_id, design_overrides")
    .not("design_overrides", "is", null);
  if (error) throw error;
  const names = await unitNames((data ?? []).map((row) => row.unit_id));

  // An override of `{}` is stored but means nothing — filter it out so the list
  // only shows units that genuinely look different.
  return (data ?? [])
    .filter((row) => {
      const overrides = row.design_overrides as ThemeOverrides | null;
      if (!overrides) return false;
      return Object.values(overrides).some((group) => group && Object.keys(group).length > 0);
    })
    .map((row) => ({
      id: row.unit_id,
      displayName: names.get(row.unit_id)?.displayName ?? "",
      unitCode: names.get(row.unit_id)?.unitCode ?? "",
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/**
 * A real unit to preview a master against, so the Design screen shows the
 * owner's own data rather than invented sample content.
 *
 * One real unit per master (the first found), to preview it against.
 */
export async function pickPreviewUnitIds(): Promise<Record<TemplateKind, string | null>> {
  const found: Record<TemplateKind, string | null> = {
    timeline: null,
    photos: null,
    before_delivery: null,
  };
  for (const unit of await listUnits()) {
    const ticked = unit.quotations.filter((q) => q.include_in_newsletter);
    if (ticked.length === 0) continue;
    const kind: TemplateKind =
      unit.delivery === "before_delivery"
        ? "before_delivery"
        : ticked.some((quotation) => quotation.gantt_schedules !== null)
          ? "timeline"
          : "photos";
    found[kind] ??= unit.id;
  }
  return found;
}

import "server-only";

/**
 * Finding a schedule worth reusing.
 *
 * A "Unit Extension" schedule built once carries the shape of that work. Rather
 * than a fixed template the tool imposes, the owner picks a real schedule from a
 * unit they have already done and re-dates it — so the library grows out of their
 * own work and stays theirs to change.
 *
 * Runs through the RLS-scoped client, so a project manager can only reuse
 * schedules from units they can already see.
 */

import { createClient } from "@/lib/supabase/server";
import { suggestDisplayName } from "@/lib/newsletter/display-name";

export interface ReusableSchedule {
  quotationId: string;
  quoteNumber: string;
  scopeOfWork: string;
  unitId: string;
  unitDisplayName: string;
  rowLabel: string;
  activities: {
    name: string;
    startDate: string;
    finishDate: string;
    tone: "normal" | "attention";
  }[];
}

/**
 * Schedules that could be copied onto a quotation with one of `scopes`.
 *
 * @param scopes the scopes of work on the unit being edited
 * @param excludeUnitId the unit being edited — its own schedules are already on
 *   screen, so offering them back would only be confusing
 */
export async function listReusableSchedules(
  scopes: readonly string[],
  excludeUnitId: string,
): Promise<ReusableSchedule[]> {
  const wanted = [...new Set(scopes.map((s) => s.trim().toLocaleLowerCase()).filter(Boolean))];
  if (wanted.length === 0) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("gantt_schedules")
    .select(
      "case_id, row_label, gantt_activities ( name, start_date, finish_date, tone, sort_order )",
    )
    // Newest first: the most recently built schedule is the likeliest template.
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const schedules = data ?? [];
  if (schedules.length === 0) return [];

  const { data: cases, error: casesError } = await supabase
    .from("newsletter_quotations")
    .select("id, unit_id, quote_number, scope_of_work")
    .in(
      "id",
      schedules.map((s) => s.case_id),
    );
  if (casesError) throw casesError;
  const caseBy = new Map((cases ?? []).map((c) => [c.id, c]));
  const unitIds = [
    ...new Set((cases ?? []).map((c) => c.unit_id).filter((id): id is string => !!id)),
  ];
  const [{ data: index, error: indexError }, { data: saved, error: savedError }] =
    await Promise.all([
      supabase
        .from("newsletter_unit_index")
        .select("unit_id, unit_code, zone, project")
        .in("unit_id", unitIds),
      supabase.from("newsletter_units").select("unit_id, display_name").in("unit_id", unitIds),
    ]);
  if (indexError) throw indexError;
  if (savedError) throw savedError;
  const savedName = new Map((saved ?? []).map((s) => [s.unit_id, s.display_name]));
  const nameOf = new Map(
    (index ?? []).map((u) => [
      u.unit_id,
      savedName.get(u.unit_id!) ?? suggestDisplayName(u.unit_code ?? "", u.zone ?? u.project ?? ""),
    ]),
  );

  const candidates: ReusableSchedule[] = [];
  for (const schedule of schedules) {
    const quotation = caseBy.get(schedule.case_id);
    if (!quotation?.id || !quotation.unit_id) continue;
    if (quotation.unit_id === excludeUnitId) continue;
    const scope = quotation.scope_of_work ?? "";
    if (!wanted.includes(scope.trim().toLocaleLowerCase())) continue;

    const activities = (schedule.gantt_activities ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((activity) => ({
        name: activity.name,
        startDate: activity.start_date,
        finishDate: activity.finish_date,
        tone: activity.tone,
      }));
    // A schedule with no bars is nothing to copy.
    if (activities.length === 0) continue;

    candidates.push({
      quotationId: quotation.id,
      quoteNumber: quotation.quote_number ?? "",
      scopeOfWork: scope,
      unitId: quotation.unit_id,
      unitDisplayName: nameOf.get(quotation.unit_id) ?? "",
      rowLabel: schedule.row_label,
      activities,
    });
  }
  return candidates;
}

"use server";

/**
 * Saving a quotation's Gantt schedule.
 *
 * The activity list is replaced wholesale rather than diffed: the editor hands
 * over the complete list the owner is looking at, and reordering, renaming and
 * deleting bars in one go is exactly what a diff would struggle with. The
 * schedule row itself is kept, so its id stays stable.
 */

import { revalidatePath } from "next/cache";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { assertCanWriteCase, checkEditRate } from "@/features/newsletter-units/guard";
import { deleteGanttScheduleSchema, saveGanttScheduleSchema } from "./schema";

/**
 * Confirm the caller may edit this case's newsletter, and return its unit and
 * the dates the schedule is built against — stored with the schedule so a later
 * move of the case dates can be reported ("no longer matches its case").
 */
async function assertCanEditQuotation(quotationId: string) {
  const { supabase, unitId } = await assertCanWriteCase(quotationId);
  await checkEditRate(supabase, "gantt-edit");
  const { data: quotation, error } = await supabase
    .from("newsletter_quotations")
    .select("planned_start_date, max_contractual_date")
    .eq("id", quotationId)
    .maybeSingle();
  if (error) throw error;
  return {
    supabase,
    unitId,
    sourceStart: quotation?.planned_start_date ?? null,
    sourceFinish: quotation?.max_contractual_date ?? null,
  };
}

/** Create or replace the schedule for one quotation. */
export async function saveGanttSchedule(input: unknown): Promise<Result<{ scheduleId: string }>> {
  try {
    const parsed = saveGanttScheduleSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { quotationId, rowLabel, activities } = parsed.data;

    const { supabase, unitId, sourceStart, sourceFinish } =
      await assertCanEditQuotation(quotationId);

    // One schedule per quotation, so upsert on that and keep the same row.
    const { data: schedule, error: scheduleError } = await supabase
      .from("gantt_schedules")
      .upsert(
        {
          case_id: quotationId,
          row_label: rowLabel,
          // Saving means "this matches the quotation as it stands now", which is
          // what makes a later date change detectable.
          source_start_date: sourceStart,
          source_finish_date: sourceFinish,
        },
        { onConflict: "case_id" },
      )
      .select("id")
      .single();
    if (scheduleError) throw scheduleError;

    // Replace the bars. Deleting first means a removed or reordered activity
    // cannot linger.
    const { error: clearError } = await supabase
      .from("gantt_activities")
      .delete()
      .eq("schedule_id", schedule.id);
    if (clearError) throw clearError;

    if (activities.length > 0) {
      const { error: insertError } = await supabase.from("gantt_activities").insert(
        activities.map((activity, index) => ({
          schedule_id: schedule.id,
          name: activity.name,
          start_date: activity.startDate,
          finish_date: activity.finishDate,
          tone: activity.tone,
          // The order the owner arranged them in, top to bottom.
          sort_order: index,
        })),
      );
      if (insertError) throw insertError;
    }

    revalidatePath("/newsletters/units");
    revalidatePath(`/newsletters/units/${unitId}`);
    return toResult({ scheduleId: schedule.id });
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Remove a quotation's schedule entirely.
 *
 * With no schedule left on any ticked quotation, the unit falls back to the
 * photo layout — which is the point: some quotations have no time schedule.
 */
export async function deleteGanttSchedule(input: unknown): Promise<Result<null>> {
  try {
    const parsed = deleteGanttScheduleSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { quotationId } = parsed.data;

    const { supabase, unitId } = await assertCanEditQuotation(quotationId);

    // The activities go with it — the foreign key cascades.
    const { error } = await supabase.from("gantt_schedules").delete().eq("case_id", quotationId);
    if (error) throw error;

    revalidatePath("/newsletters/units");
    revalidatePath(`/newsletters/units/${unitId}`);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

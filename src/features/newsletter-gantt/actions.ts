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
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import {
  deleteGanttScheduleSchema,
  deleteScheduleTemplateSchema,
  saveGanttScheduleSchema,
  saveScheduleTemplateSchema,
} from "./schema";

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

/** Every screen that offers the templates. */
function revalidateTemplates() {
  revalidatePath("/newsletters/templates");
  revalidatePath("/newsletters/units/[id]", "page");
}

/**
 * Add a timeline template or change one (plan 030).
 *
 * Admin-only: one template is offered on every unit doing that kind of work.
 * Schedules already built from it are not touched — a template only fills in
 * the bars at the moment someone uses it.
 */
export async function saveScheduleTemplate(input: unknown): Promise<Result<{ id: string }>> {
  try {
    const user = await requireRole("admin");
    const supabase = await createClient();
    await checkEditRate(supabase, "schedule-template");
    const parsed = saveScheduleTemplateSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { id, name, products, durations, mobilizationDays, activities } = parsed.data;
    const { handoverDaysShort, handoverDaysLong, handoverLongFrom } = parsed.data;

    const { data: clash, error: clashError } = await supabase
      .from("schedule_templates")
      .select("id")
      .ilike("name", name.replace(/[%_\\]/g, "\\$&"))
      .limit(5);
    if (clashError) throw clashError;
    if ((clash ?? []).some((row) => row.id !== id)) {
      throw new ValidationError([], "Another template already has that name.");
    }

    const row = {
      name,
      products: [...new Set(products)],
      durations: [...new Set(durations)].sort((a, b) => a - b),
      mobilization_days: mobilizationDays,
      activities,
      handover_days_short: handoverDaysShort,
      handover_days_long: handoverDaysLong,
      handover_long_from: handoverLongFrom,
      updated_by: user.id,
    };
    if (id) {
      const { data, error } = await supabase
        .from("schedule_templates")
        .update(row)
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new ValidationError([], "That template is no longer there. Refresh the page.");
      }
      revalidateTemplates();
      return toResult({ id });
    }

    // A new one goes to the end of the list.
    const { data: last, error: lastError } = await supabase
      .from("schedule_templates")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);
    if (lastError) throw lastError;
    const { data: created, error } = await supabase
      .from("schedule_templates")
      .insert({ ...row, sort_order: (last?.[0]?.sort_order ?? 0) + 10 })
      .select("id")
      .single();
    if (error) throw error;
    revalidateTemplates();
    return toResult({ id: created.id });
  } catch (err) {
    return fromError(err);
  }
}

/** Remove a timeline template. Schedules built from it stay as they are. */
export async function deleteScheduleTemplate(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const supabase = await createClient();
    await checkEditRate(supabase, "schedule-template");
    const parsed = deleteScheduleTemplateSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { error } = await supabase.from("schedule_templates").delete().eq("id", parsed.data.id);
    if (error) throw error;
    revalidateTemplates();
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

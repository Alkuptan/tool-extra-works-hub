/**
 * The Gantt schedule for one quotation.
 *
 * Built by hand the first time, then saved, recalled every cycle and editable —
 * the owner's explicit choice (docs/SPEC.md, "Gantt schedule"). The form, the
 * action and the tests all import these schemas.
 */

import { z } from "zod";
import type { Enums } from "@/lib/supabase/database.types";

export const GANTT_TONES = [
  "normal",
  "attention",
] as const satisfies readonly Enums<"gantt_tone">[];
export const ganttToneSchema = z.enum(GANTT_TONES);
export type GanttTone = (typeof GANTT_TONES)[number];

/** A calendar date, as an `<input type="date">` produces it. */
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date for every activity.");

export const ganttActivityInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Every activity needs a name.")
      .max(300, "That activity name is too long — 300 characters at most."),
    startDate: calendarDate,
    finishDate: calendarDate,
    tone: ganttToneSchema.default("normal"),
  })
  // Mirrors the CHECK constraint `gantt_activities_dates_ordered`: a bar that
  // ends before it starts would draw backwards.
  .refine((activity) => activity.finishDate >= activity.startDate, {
    message: "An activity cannot finish before it starts.",
    path: ["finishDate"],
  });
export type GanttActivityInput = z.infer<typeof ganttActivityInputSchema>;

export const saveGanttScheduleSchema = z.object({
  quotationId: z.guid(),
  /** The vertical band's text. Blank falls back to the scope of work. */
  rowLabel: z
    .string()
    .trim()
    .max(120, "That label is too long for the band — 120 characters at most.")
    .default(""),
  /**
   * The whole activity list, replacing whatever was there. An empty list is
   * meaningful: it clears the schedule, which switches the unit back to the
   * photo layout.
   */
  activities: z
    .array(ganttActivityInputSchema)
    .max(40, "Forty bars is more than the chart can show legibly."),
});
export type SaveGanttScheduleInput = z.infer<typeof saveGanttScheduleSchema>;

export const deleteGanttScheduleSchema = z.object({
  quotationId: z.guid(),
});

/**
 * A timeline template (plan 030): the activities of one kind of work with their
 * share of the working days. Admin-only to change.
 */
export const templateActivitySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Every activity needs a name.")
    .max(300, "That activity name is too long — 300 characters at most."),
  share: z
    .number("Give every activity a share.")
    .positive("An activity's share must be more than zero.")
    .max(1000, "That share is too large."),
});

export const saveScheduleTemplateSchema = z.object({
  /** Missing = a new template. */
  id: z.guid().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Give the template a name.")
    .max(120, "That name is too long — 120 characters at most."),
  products: z
    .array(z.string().trim().min(1).max(120))
    .max(30, "Thirty products is the most one template can be offered for."),
  durations: z
    .array(
      z
        .number()
        .int("A duration is a whole number of days.")
        .min(1, "A duration is at least one day.")
        .max(1500, "A duration can be 1,500 days at most."),
    )
    .min(1, "Give at least one total duration, in days.")
    .max(12, "Twelve durations is the most one template can offer."),
  mobilizationDays: z
    .number()
    .int("Mobilization is a whole number of days.")
    .min(0, "Mobilization cannot be less than zero days.")
    .max(365, "Mobilization can be 365 days at most."),
  activities: z
    .array(templateActivitySchema)
    .min(1, "A template needs at least one activity.")
    .max(
      38,
      "Thirty-eight activities is the most a schedule can hold between mobilization and handing over.",
    ),
  handoverDaysShort: z
    .number()
    .int("Handing over is a whole number of days.")
    .min(0, "Handing over cannot be less than zero days.")
    .max(90, "Handing over can be 90 days at most."),
  handoverDaysLong: z
    .number()
    .int("Handing over is a whole number of days.")
    .min(0, "Handing over cannot be less than zero days.")
    .max(90, "Handing over can be 90 days at most."),
  handoverLongFrom: z
    .number()
    .int("Give the duration the longer handing over starts from as whole days.")
    .min(1, "The longer handing over starts from a duration of at least one day.")
    .max(1500, "That duration is too long."),
});
export type SaveScheduleTemplateInput = z.infer<typeof saveScheduleTemplateSchema>;

export const deleteScheduleTemplateSchema = z.object({ id: z.guid() });

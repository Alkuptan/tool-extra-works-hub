import { z } from "zod";

export const REQUEST_KINDS = ["finish_date", "hold", "resume"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** Which finish a date request moves. A hold may also move none. */
export const FINISHES = ["planned", "contractual", "both"] as const;
export const HOLD_SHIFTS = ["planned", "contractual", "both", "none"] as const;

const reason = z.string().trim().min(3, "Give a reason (at least three characters).").max(1000);
const note = z.string().trim().min(3, "A note is required.").max(1000);

/** A PM asks: a new finish date, a hold, or to resume. */
export const requestChangeSchema = z
  .object({
    caseId: z.guid(),
    kind: z.enum(REQUEST_KINDS),
    finish: z.enum(FINISHES).optional(),
    newDate: z.iso.date().optional(),
    reason,
  })
  .refine((v) => v.kind !== "finish_date" || (v.finish && v.newDate), {
    message: "Choose which finish and the new date.",
  });

/** A PM asks for a figure below what the case started the month with (plan 068). */
export const lowerPocSchema = z.object({
  caseId: z.guid(),
  // typed as a percent (0–100), stored as a fraction
  percent: z.coerce
    .number({ message: "Enter a number." })
    .min(0, "Progress cannot be below 0%.")
    .max(100, "Progress cannot be above 100%."),
  reason,
});

/** A PM puts their own case on hold, or takes it off: no approval (plan 038). */
export const setHoldSchema = z.object({ caseId: z.guid(), on: z.boolean(), reason });

export const withdrawRequestSchema = z.object({ requestId: z.guid() });

/** The admin decides. `finish` may switch a date request's finish, and is required to approve a hold. */
export const decideRequestSchema = z.object({
  requestId: z.guid(),
  approve: z.boolean(),
  finish: z.enum(HOLD_SHIFTS).optional(),
  note,
});

/** The admin acts directly on a case. */
export const adminChangeSchema = z
  .object({
    caseId: z.guid(),
    kind: z.enum(REQUEST_KINDS),
    finish: z.enum(HOLD_SHIFTS).optional(),
    newDate: z.iso.date().optional(),
    note,
  })
  .refine((v) => v.kind !== "finish_date" || (v.finish && v.finish !== "none" && v.newDate), {
    message: "Choose which finish and the new date.",
  })
  .refine((v) => v.kind !== "hold" || v.finish, {
    message: "Choose which finish dates this hold will move.",
  });

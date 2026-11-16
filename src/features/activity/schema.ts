import { z } from "zod";

// The activity log (docs/SPEC.md → "Activity log"). One list of everything the
// tool records; the database function `activity_log` gathers it.

export const ACTIVITY_KINDS = [
  "change",
  "setting",
  "progress",
  "assignment",
  "request",
  "import",
  "email",
  "update",
  "newsletter",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_PAGE_SIZE = 100;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

/** The filters in the address bar. Anything unreadable is dropped, never an error. */
export const activityFiltersSchema = z.object({
  from: z.preprocess(blankToUndefined, day.optional()).catch(undefined),
  to: z.preprocess(blankToUndefined, day.optional()).catch(undefined),
  person: z.preprocess(blankToUndefined, z.guid().optional()).catch(undefined),
  kind: z.preprocess(blankToUndefined, z.enum(ACTIVITY_KINDS).optional()).catch(undefined),
  q: z.preprocess(blankToUndefined, z.string().trim().max(80).optional()).catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type ActivityFilters = z.infer<typeof activityFiltersSchema>;

export const revertChangeSchema = z.object({
  changeId: z.guid(),
  note: z
    .string()
    .trim()
    .min(3, "Say why in a few words (at least 3 letters).")
    .max(500, "Keep the note under 500 characters."),
});
export type RevertChangeInput = z.infer<typeof revertChangeSchema>;

/**
 * Schemas for the covering email's wording and its CC rules.
 *
 * The editor, the actions and the tests all import these, so the browser and the
 * server can never disagree about what is valid.
 */

import { z } from "zod";

/** Limits match the CHECK constraints in migration 0015. */
export const saveMailSettingsSchema = z.object({
  subjectTemplate: z
    .string()
    .trim()
    .min(1, "The subject cannot be empty.")
    .max(300, "That subject is too long — 300 characters at most."),
  bodyTemplate: z
    .string()
    .trim()
    .min(1, "The message cannot be empty.")
    .max(8000, "That message is too long — 8000 characters at most."),
  // Bounds match the CHECK constraint in migration 0016.
  imageWidthPx: z
    .number()
    .int()
    .min(200, "Below 200 the newsletter is unreadable in an email.")
    .max(1400, "Above 1400 it forces a sideways scroll in Outlook.")
    .default(500),
  // Empty is normal: many people would rather let Outlook sign it.
  signature: z
    .string()
    .max(4000, "That signature is too long — 4000 characters at most.")
    .default(""),
});
export type SaveMailSettingsInput = z.infer<typeof saveMailSettingsSchema>;

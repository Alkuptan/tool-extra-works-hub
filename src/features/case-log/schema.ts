import { z } from "zod";

export const LOG_KINDS = {
  update: "Update sent",
  baseline: "Baseline",
  appreciation: "Appreciation",
  escalation: "Escalation",
} as const;
export type LogKind = keyof typeof LOG_KINDS;

export const logEntrySchema = z.object({
  caseId: z.guid(),
  kind: z.enum(Object.keys(LOG_KINDS) as [LogKind, ...LogKind[]]),
  on: z.iso.date({ message: "Choose a date." }),
  note: z.string().trim().max(1000).optional(),
});

export const removeLogEntrySchema = z.object({
  id: z.guid(),
  note: z.string().trim().min(3, "Say why it is removed.").max(500),
});

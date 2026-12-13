import { z } from "zod";

export const EMAIL_KINDS = { welcome: "Welcome", handover: "Work handover" } as const;
export type EmailKind = keyof typeof EMAIL_KINDS;

export const markSentSchema = z.object({
  kind: z.enum(["welcome", "handover"]),
  caseIds: z.array(z.guid()).min(1).max(20),
  sentTo: z.string().trim().max(500).optional(),
  keyPoints: z.array(z.string().trim().max(1000)).max(30).optional(),
  completion: z.iso.date().optional(),
  attachmentPath: z.string().max(500).optional(),
  sentOn: z.iso.date({ message: "Choose the day it was sent." }),
});

export const undoSentSchema = z.object({
  id: z.guid(),
  note: z.string().trim().min(3, "Say why.").max(500),
});

export const saveTemplateSchema = z.object({
  kind: z.enum(["welcome", "handover"]),
  subject: z.string().trim().min(3).max(300),
  body: z.string().trim().min(10).max(20000),
});

export const saveKeyPointsSchema = z.object({
  scope: z.string().trim().min(1).max(120),
  points: z.array(z.string().trim().min(1).max(1000)).max(30),
});

export const surveyLinkSchema = z.object({
  link: z.url({ message: "Enter a full link starting with https://." }).max(1000),
});

/** The client's email, saved from a case by whoever holds it (0069). */
export const setClientEmailSchema = z.object({
  caseId: z.guid(),
  emails: z.string().trim().min(3, "Enter the client's email address.").max(1000),
});

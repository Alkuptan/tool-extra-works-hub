import { z } from "zod";

const email = z.email("Enter a valid email address.");

export const saveTeamSchema = z.object({
  id: z.guid().optional(),
  name: z.string().trim().min(1, "A team needs a name.").max(80),
  leaderName: z.string().trim().max(120).optional(),
  leaderEmail: z.union([z.literal(""), email]).optional(),
});

export const deleteTeamSchema = z.object({ id: z.guid() });

/** Addresses typed one per line, or separated by ; or , */
export function splitEmails(text: string): string[] {
  return text
    .split(/[;,\n]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The list copied on every email the tool prepares. */
export const saveMainCcSchema = z.object({
  emails: z.array(email).max(30, "At most 30 addresses."),
});

/** A zone's team; no team clears it (its unassigned cases stay with the admin). */
export const setZoneTeamSchema = z.object({
  zoneName: z.string().trim().min(1, "Name the zone.").max(120),
  teamId: z.guid().nullable(),
});

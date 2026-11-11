import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const createPmSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  team: optionalText(80),
  workEmail: z.union([z.literal(""), z.email("Enter a valid email address.")]).optional(),
});

export const updatePmSchema = z.object({
  id: z.guid(),
  name: z.string().trim().min(1, "Name is required.").max(120),
  team: optionalText(80),
  workEmail: z.union([z.literal(""), z.email("Enter a valid email address.")]).optional(),
  isActive: z.boolean(),
  /** The login this PM signs in with. Empty = no login (a former PM, or not invited yet). */
  profileId: z.union([z.literal(""), z.guid()]).optional(),
});

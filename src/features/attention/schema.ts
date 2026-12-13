import { z } from "zod";

/** Asking for the newsletters due: every PM's, or one PM's (the name as the list shows it). */
export const dueNewslettersSchema = z.object({
  pm: z.string().trim().max(200).optional(),
});

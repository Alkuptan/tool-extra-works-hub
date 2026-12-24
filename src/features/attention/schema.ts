import { z } from "zod";

/** Asking for the newsletters due: every PM's, or one PM's (the name as the list shows it). */
export const dueNewslettersSchema = z.object({
  // the PM filter as the address carries it: one name, or a pick (`a|b`, `!a|b`)
  pm: z.string().trim().max(6000).optional(),
});

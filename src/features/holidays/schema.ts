import { z } from "zod";

export const addHolidaySchema = z.object({
  day: z.iso.date({ message: "Choose a date." }),
  name: z.string().trim().max(80).optional(),
});

export const removeHolidaySchema = z.object({
  day: z.iso.date(),
});

import { z } from "zod";

// Blank boxes mean "not entered" (null); numbers are EGP, 0 or more.
const amount = z.union([z.literal(""), z.coerce.number().min(0, "Enter 0 or more.").max(1e13)]);
const toNull = (v: number | "") => (v === "" ? null : v);

const streamFigures = z.object({
  revenue: amount,
  revenueTarget: amount,
  salesTarget: amount,
  deferred: amount,
});

export const saveMonthlyFiguresSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Choose a month."),
  afterDelivery: streamFigures,
  beforeDelivery: streamFigures,
  gpRevenue: amount,
  cogs: amount,
  products: z
    .array(
      z.object({
        product: z.string().trim().min(1).max(120),
        studied: amount,
        paid: amount,
      }),
    )
    .max(100)
    // studied / paid counts are no longer entered (owner, 2026-11-16); the
    // stored history stays in the database
    .default([]),
});
export type SaveMonthlyFigures = z.infer<typeof saveMonthlyFiguresSchema>;

export { toNull };

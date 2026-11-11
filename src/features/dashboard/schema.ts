import { z } from "zod";

/** Dashboard filters, from the URL. Unknown values are dropped, never trusted. */
export const dashboardFiltersSchema = z.object({
  stream: z.enum(["after_delivery", "before_delivery"]).catch("after_delivery"),
  year: z.coerce.number().int().min(2015).max(2100).optional().catch(undefined),
  month: z.coerce.number().int().min(1).max(12).optional().catch(undefined),
  zone: z.string().trim().min(1).max(120).optional().catch(undefined),
  product: z.string().trim().min(1).max(200).optional().catch(undefined),
  contractor: z.string().trim().min(1).max(200).optional().catch(undefined),
  pm: z.guid().optional().catch(undefined),
});
export type DashboardFilters = z.infer<typeof dashboardFiltersSchema>;

export type DashboardMonth = {
  m: number;
  sales: number;
  sales_target: number | null;
  revenue: number | null;
  revenue_target: number | null;
  deferred: number | null;
  gp_revenue: number | null;
  cogs: number | null;
  updates: number;
  appreciations: number;
  escalations: number;
};

export type DashboardData = {
  year: number;
  cases: number;
  invoice_value: number;
  agreement_value: number;
  active_volume: number;
  open_cases: number;
  by_status: Record<string, number>;
  by_schedule: Record<string, number>;
  breakdown: { dim: string; name: string; cases: number; value: number; active: number }[];
  monthly: DashboardMonth[];
  products: { product: string; studied: number; paid: number }[];
  options: { zones: string[]; products: string[]; contractors: string[] };
};

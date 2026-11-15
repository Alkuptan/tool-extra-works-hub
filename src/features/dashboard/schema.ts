import { z } from "zod";

/** The case statuses the status filter offers. */
export const DASHBOARD_STATUSES = [
  "unassigned",
  "not_started",
  "in_progress",
  "completed",
  "hold",
  "cancelled",
  "void",
  "fees",
] as const;

/** Rows of the case table shown per page. */
export const DASHBOARD_PAGE_SIZE = 25;

/** Dashboard filters, from the URL. Unknown values are dropped, never trusted. */
export const dashboardFiltersSchema = z.object({
  stream: z.enum(["after_delivery", "before_delivery"]).catch("after_delivery"),
  year: z.coerce.number().int().min(2015).max(2100).optional().catch(undefined),
  month: z.coerce.number().int().min(1).max(12).optional().catch(undefined),
  zone: z.string().trim().min(1).max(120).optional().catch(undefined),
  product: z.string().trim().min(1).max(200).optional().catch(undefined),
  contractor: z.string().trim().min(1).max(200).optional().catch(undefined),
  pm: z.guid().optional().catch(undefined),
  status: z.enum(DASHBOARD_STATUSES).optional().catch(undefined),
  unit: z.string().trim().min(1).max(60).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).catch(1),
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

/** Totals of the chosen year (or one month of it); finance figures are null when hidden. */
export type DashboardPeriod = {
  sales: number;
  sales_target: number | null;
  revenue: number | null;
  revenue_target: number | null;
  gp_revenue: number | null;
  cogs: number | null;
  deferred: number | null;
};

export type DashboardData = {
  year: number;
  cases: number;
  units: number;
  awarded: number;
  not_awarded: number;
  finished: Partial<Record<"ahead" | "on_schedule" | "behind" | "no_date", number>>;
  log_totals: { newsletters: number; appreciations: number; escalations: number };
  quotes: { studied: number; paid: number };
  period: { current?: DashboardPeriod; previous?: DashboardPeriod };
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

export type DashboardCaseRow = {
  id: string;
  case_ref: string | null;
  quotation_id: number | null;
  unit_code: string | null;
  product: string;
  pm: string;
  value: number | null;
  contractor: string;
  paid_on: string | null;
  status: string;
  schedule: string | null;
  poc: number | null;
  planned: number | null;
  finish: string | null;
};
export type DashboardCases = { total: number; rows: DashboardCaseRow[] };

/** a / b as a 0–1 fraction; null when either is missing or b is zero. */
export function ratio(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  const top = Number(a);
  const bottom = Number(b);
  return bottom === 0 || Number.isNaN(top) || Number.isNaN(bottom) ? null : top / bottom;
}

/** Gross profit margin of a period: (revenue − COGS) / revenue. */
export function grossMargin(period: DashboardPeriod | undefined): number | null {
  if (!period || period.gp_revenue === null || period.cogs === null) return null;
  return ratio(Number(period.gp_revenue) - Number(period.cogs), period.gp_revenue);
}

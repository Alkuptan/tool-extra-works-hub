import "server-only";
import { createClient } from "@/lib/supabase/server";
import { caseSource, type CaseSource } from "@/features/cases/queries";
import {
  DASHBOARD_PAGE_SIZE,
  type DashboardCases,
  type DashboardData,
  type DashboardFilters,
} from "./schema";

// the generated types mark every argument required; NULL means "no filter"
const orNull = <T>(v: T | undefined) => (v ?? null) as unknown as T;

function filterArgs(filters: DashboardFilters) {
  return {
    p_stream: filters.stream,
    p_year: orNull(filters.year),
    p_month: orNull(filters.month),
    p_zone: orNull(filters.zone),
    p_product: orNull(filters.product),
    p_contractor: orNull(filters.contractor),
    p_pm: orNull(filters.pm),
    p_status: orNull<string>(filters.status),
    p_unit: orNull(filters.unit),
  };
}

/**
 * Where the Dashboard takes its cases from (plan 054 step 5): the page asks
 * once and hands the answer to both reads below.
 */
export function dashboardSource(): Promise<CaseSource> {
  return caseSource();
}

/**
 * Everything one dashboard page shows, computed in the database (0024
 * dashboard(); 0060 dashboard_saved(), the same over the saved figures).
 */
export async function getDashboard(
  filters: DashboardFilters,
  source: Promise<CaseSource> = caseSource(),
): Promise<DashboardData> {
  const supabase = await createClient();
  const saved = (await source) === "case_saved";
  const { data, error } = await supabase.rpc(
    saved ? "dashboard_saved" : "dashboard",
    filterArgs(filters),
  );
  if (error) throw error;
  return data as unknown as DashboardData;
}

/** One page of the case table under the dashboard, same filters, largest invoice first. */
export async function getDashboardCases(
  filters: DashboardFilters,
  source: Promise<CaseSource> = caseSource(),
): Promise<DashboardCases> {
  const supabase = await createClient();
  const saved = (await source) === "case_saved";
  const { data, error } = await supabase.rpc(saved ? "dashboard_cases_saved" : "dashboard_cases", {
    ...filterArgs(filters),
    p_limit: DASHBOARD_PAGE_SIZE,
    p_offset: (filters.page - 1) * DASHBOARD_PAGE_SIZE,
  });
  if (error) throw error;
  return data as unknown as DashboardCases;
}

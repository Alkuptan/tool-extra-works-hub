import "server-only";
import { createClient } from "@/lib/supabase/server";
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

/** Everything one dashboard page shows, computed in the database (0024 dashboard()). */
export async function getDashboard(filters: DashboardFilters): Promise<DashboardData> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard", filterArgs(filters));
  if (error) throw error;
  return data as unknown as DashboardData;
}

/** One page of the case table under the dashboard, same filters, largest invoice first. */
export async function getDashboardCases(filters: DashboardFilters): Promise<DashboardCases> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_cases", {
    ...filterArgs(filters),
    p_limit: DASHBOARD_PAGE_SIZE,
    p_offset: (filters.page - 1) * DASHBOARD_PAGE_SIZE,
  });
  if (error) throw error;
  return data as unknown as DashboardCases;
}

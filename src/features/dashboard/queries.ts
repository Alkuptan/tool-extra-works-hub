import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { DashboardData, DashboardFilters } from "./schema";

/** Everything one dashboard page shows, computed in the database (0014 dashboard()). */
export async function getDashboard(filters: DashboardFilters): Promise<DashboardData> {
  const supabase = await createClient();
  // the generated types mark every argument required; NULL means "no filter"
  const orNull = <T>(v: T | undefined) => (v ?? null) as unknown as T;
  const { data, error } = await supabase.rpc("dashboard", {
    p_stream: filters.stream,
    p_year: orNull(filters.year),
    p_month: orNull(filters.month),
    p_zone: orNull(filters.zone),
    p_product: orNull(filters.product),
    p_contractor: orNull(filters.contractor),
    p_pm: orNull(filters.pm),
  });
  if (error) throw error;
  return data as unknown as DashboardData;
}

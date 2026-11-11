import "server-only";
import { createClient } from "@/lib/supabase/server";

export type StreamFigures = {
  revenue: number | null;
  revenueTarget: number | null;
  salesTarget: number | null;
  deferred: number | null;
};
export type MonthFigures = {
  afterDelivery: StreamFigures;
  beforeDelivery: StreamFigures;
  gpRevenue: number | null;
  cogs: number | null;
  products: { product: string; studied: number | null; paid: number | null }[];
};

const empty = (): StreamFigures => ({
  revenue: null,
  revenueTarget: null,
  salesTarget: null,
  deferred: null,
});

/** What has been entered for one month, plus every product ever counted (for the rows). */
export async function getMonthFigures(month: string): Promise<MonthFigures> {
  const supabase = await createClient();
  const [finance, sales, gp, counts, allProducts] = await Promise.all([
    supabase.from("monthly_finance").select("*").eq("month", month),
    supabase.from("monthly_sales_targets").select("*").eq("month", month),
    supabase.from("monthly_gross_profit").select("*").eq("month", month).maybeSingle(),
    supabase.from("monthly_product_counts").select("*").eq("month", month),
    supabase.from("monthly_product_counts").select("product"),
  ]);
  for (const r of [finance, sales, gp, counts, allProducts]) if (r.error) throw r.error;

  const figures: MonthFigures = {
    afterDelivery: empty(),
    beforeDelivery: empty(),
    gpRevenue: gp.data?.revenue ?? null,
    cogs: gp.data?.cogs ?? null,
    products: [],
  };
  const slot = (stream: string) =>
    stream === "after_delivery" ? figures.afterDelivery : figures.beforeDelivery;
  for (const f of finance.data ?? []) {
    Object.assign(slot(f.stream), {
      revenue: f.revenue,
      revenueTarget: f.revenue_target,
      deferred: f.deferred,
    });
  }
  for (const s of sales.data ?? []) slot(s.stream).salesTarget = s.sales_target;

  const names = new Set((allProducts.data ?? []).map((p) => p.product));
  const thisMonth = new Map((counts.data ?? []).map((c) => [c.product, c]));
  figures.products = [...names].sort().map((product) => ({
    product,
    studied: thisMonth.get(product)?.studied ?? null,
    paid: thisMonth.get(product)?.paid ?? null,
  }));
  return figures;
}

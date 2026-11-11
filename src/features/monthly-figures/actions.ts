"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { saveMonthlyFiguresSchema, toNull } from "./schema";

// The 0014 tables let only admins insert or update (RLS); this action checks
// the admin and the shape, then upserts what was entered.

export async function saveMonthlyFigures(input: unknown): Promise<Result<null>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveMonthlyFiguresSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const d = parsed.data;
    const supabase = await createClient();
    const stamp = { updated_by: user.id, updated_at: new Date().toISOString() };
    const streams = [
      ["after_delivery", d.afterDelivery],
      ["before_delivery", d.beforeDelivery],
    ] as const;

    const finance = streams
      .map(([stream, f]) => ({
        month: d.month,
        stream,
        revenue: toNull(f.revenue),
        revenue_target: toNull(f.revenueTarget),
        deferred: toNull(f.deferred),
        ...stamp,
      }))
      .filter((r) => r.revenue !== null || r.revenue_target !== null || r.deferred !== null);
    const sales = streams
      .filter(([, f]) => f.salesTarget !== "")
      .map(([stream, f]) => ({
        month: d.month,
        stream,
        sales_target: Number(f.salesTarget),
        ...stamp,
      }));
    const products = d.products
      .filter((p) => p.studied !== "" || p.paid !== "")
      .map((p) => ({
        month: d.month,
        product: p.product,
        studied: Number(p.studied || 0),
        paid: Number(p.paid || 0),
        ...stamp,
      }));

    const writes = [
      finance.length ? supabase.from("monthly_finance").upsert(finance) : null,
      sales.length ? supabase.from("monthly_sales_targets").upsert(sales) : null,
      d.gpRevenue !== "" && d.cogs !== ""
        ? supabase.from("monthly_gross_profit").upsert({
            month: d.month,
            revenue: Number(d.gpRevenue),
            cogs: Number(d.cogs),
            ...stamp,
          })
        : null,
      products.length ? supabase.from("monthly_product_counts").upsert(products) : null,
    ];
    for (const result of await Promise.all(writes)) {
      if (result?.error) throw result.error;
    }
    revalidatePath("/monthly-figures");
    revalidatePath("/dashboard");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

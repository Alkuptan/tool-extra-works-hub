"use server";

import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import type { ToolLine } from "./match";
import { invoiceLinesSchema } from "./schema";

/**
 * The agreements the tool holds for the serials read from the contractors'
 * invoice files (plan 075), with the money of the revenue rule and the PM's
 * progress around the month. A read, admin only (the dry cost is admin-only
 * money; 0080 contractor_invoice_lines asks again): nothing is changed and
 * the files themselves never leave the browser.
 */
export async function contractorInvoiceLines(input: unknown): Promise<Result<ToolLine[]>> {
  try {
    await requireRole("admin");
    const parsed = invoiceLinesSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("contractor_invoice_lines", {
      p_month: parsed.data.month,
      p_keys: parsed.data.keys,
    });
    if (error) throw toRuleError(error);
    return toResult((data ?? []) as ToolLine[]);
  } catch (err) {
    return fromError(err);
  }
}

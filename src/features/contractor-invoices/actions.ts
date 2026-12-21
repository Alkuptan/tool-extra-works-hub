"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import type { ToolLine } from "./match";
import {
  invoiceLinesSchema,
  reviewMonthSchema,
  saveReviewSchema,
  savedLineSchema,
  type SavedLine,
} from "./schema";
import type { Json } from "@/lib/supabase/database.types";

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

/** A saved invoice with its lines, to open the month again. */
export type SavedReviewFile = {
  name: string;
  system: "GS" | "OD";
  contractor: "golf" | "marina";
  linesRead: number;
  lines: SavedLine[];
};

/**
 * Keeps a month's review (plan 079): one invoice per system and contractor,
 * its lines with the totals the admin approved. Saving the month again
 * replaces what was kept for the same system and contractor.
 */
export async function saveInvoiceReview(input: unknown): Promise<Result<{ saved: number }>> {
  try {
    const user = await requireRole("admin");
    const parsed = saveReviewSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.from("contractor_invoices").upsert(
      parsed.data.files.map((file) => ({
        month: parsed.data.month,
        finance_system: file.system,
        contractor: file.contractor,
        file_name: file.name,
        lines_read: file.linesRead,
        lines: file.lines as unknown as Json,
        invoice_claimed: file.invoiceClaimed,
        invoice_approved: file.invoiceApproved,
        revenue_approved: file.revenueApproved,
        revenue_pm: file.revenuePm,
        saved_by: user.id,
        saved_at: new Date().toISOString(),
      })),
      { onConflict: "month,finance_system,contractor" },
    );
    if (error) throw toRuleError(error);
    revalidatePath("/contractor-targets/invoices");
    return toResult({ saved: parsed.data.files.length });
  } catch (err) {
    return fromError(err);
  }
}

/** The invoices kept for a month, with their lines (a read, admin only). */
export async function savedInvoiceReview(input: unknown): Promise<Result<SavedReviewFile[]>> {
  try {
    await requireRole("admin");
    const parsed = reviewMonthSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("contractor_invoices")
      .select("finance_system, contractor, file_name, lines_read, lines")
      .eq("month", parsed.data.month)
      .order("finance_system")
      .order("contractor");
    if (error) throw toRuleError(error);
    return toResult(
      (data ?? []).map((row) => ({
        name: row.file_name,
        system: row.finance_system as SavedReviewFile["system"],
        contractor: row.contractor as SavedReviewFile["contractor"],
        linesRead: row.lines_read,
        // a line that no longer reads as one is left out, never guessed
        lines: (Array.isArray(row.lines) ? row.lines : []).flatMap((line) => {
          const read = savedLineSchema.safeParse(line);
          return read.success ? [read.data] : [];
        }),
      })),
    );
  } catch (err) {
    return fromError(err);
  }
}

/** Removes what was kept for a month (the admin's own decision; the files are not in the tool). */
export async function removeInvoiceReview(input: unknown): Promise<Result<{ removed: number }>> {
  try {
    await requireRole("admin");
    const parsed = reviewMonthSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("contractor_invoices")
      .delete()
      .eq("month", parsed.data.month)
      .select("id");
    if (error) throw toRuleError(error);
    revalidatePath("/contractor-targets/invoices");
    return toResult({ removed: data?.length ?? 0 });
  } catch (err) {
    return fromError(err);
  }
}

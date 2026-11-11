"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import { log } from "@/lib/log";
import { financeSwitchSchema, importFinanceSchema } from "./schema";

// The workbook is read in the admin's browser (src/features/finance/parse.ts),
// so the Excel library never ships in the Worker. The rows arrive here, are
// checked, and go to import_finance() (0012), which re-checks the admin.

export async function importFinance(input: unknown): Promise<Result<{ uploadId: string }>> {
  try {
    const user = await requireRole("admin");
    const parsed = importFinanceSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("import_finance", {
      p_system: parsed.data.system,
      p_file_name: parsed.data.fileName,
      p_as_of: parsed.data.asOf,
      p_rows: parsed.data.lines,
    });
    if (error) throw toRuleError(error);
    log.info("Finance file imported", {
      userId: user.id,
      system: parsed.data.system,
      rows: parsed.data.lines.length,
    });
    revalidatePath("/finance");
    revalidatePath("/cases", "layout");
    return toResult({ uploadId: String(data) });
  } catch (err) {
    return fromError(err);
  }
}

export async function setFinanceForViewers(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = financeSwitchSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_finance_for_viewers", { p_on: parsed.data.on });
    if (error) throw toRuleError(error);
    revalidatePath("/finance"); // the switch's own label
    revalidatePath("/", "layout"); // viewers' menus
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

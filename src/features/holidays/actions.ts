"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { addHolidaySchema, removeHolidaySchema } from "./schema";

// Holidays feed the "open agreement days" count (0009). RLS lets only admins write.

export async function addHoliday(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = addHolidaySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("holidays")
      .upsert({ day: parsed.data.day, name: parsed.data.name || null });
    if (error) throw error;
    revalidatePath("/holidays");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function removeHoliday(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = removeHolidaySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.from("holidays").delete().eq("day", parsed.data.day);
    if (error) throw error;
    revalidatePath("/holidays");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

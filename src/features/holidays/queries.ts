import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type Holiday = Tables<"holidays">;

/** Every listed holiday, newest first. Everyone signed in may read them. */
export async function listHolidays(): Promise<Holiday[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("holidays")
    .select("*")
    .order("day", { ascending: false });
  if (error) throw error;
  return data;
}

import "server-only";

import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/features/newsletter-units/queries";
import type { Database } from "@/lib/supabase/database.types";

export type ContractorTargetRow = Database["public"]["Views"]["contractor_month_targets"]["Row"];
export type TemplateRow = Database["public"]["Views"]["contractor_agreements"]["Row"];

export async function getContractorMonth(month: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contractor_target_months")
    .select("*")
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The month's targets (RLS: a PM gets their own cases, once issued). */
export async function listContractorTargets(month: string): Promise<ContractorTargetRow[]> {
  const supabase = await createClient();
  return readAll((from, to) =>
    supabase
      .from("contractor_month_targets")
      .select("*")
      .eq("month", month)
      .order("contractor")
      .order("site_engineer")
      .order("unit_code")
      .order("agreement_id")
      .range(from, to),
  );
}

/** Every open agreement, for the progress template. */
export async function listTemplateRows(): Promise<TemplateRow[]> {
  const supabase = await createClient();
  return readAll((from, to) =>
    supabase
      .from("contractor_agreements")
      .select("*")
      .order("contractor")
      .order("site_engineer")
      .order("unit_code")
      .order("agreement_id")
      .range(from, to),
  );
}

export async function recentProgressUploads(limit = 6) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contractor_progress_uploads")
    .select("id, file_name, uploaded_at, rows_in_file, agreements_changed, engineers_changed")
    .order("uploaded_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

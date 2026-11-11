import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type ImportBatch = Tables<"import_batches"> & {
  uploaded_by_profile: Pick<Tables<"profiles">, "full_name"> | null;
};

/** Admin only — RLS returns nothing to anyone else. */
export async function listImportBatches(): Promise<ImportBatch[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("import_batches")
    .select("*, uploaded_by_profile:profiles!import_batches_uploaded_by_fkey(full_name)")
    .order("uploaded_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
}

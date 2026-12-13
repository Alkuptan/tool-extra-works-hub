import "server-only";

import { createClient } from "@/lib/supabase/server";
import { readFullCopyNote, type FullCopyNote } from "./full-copy";

/** Every data feed link, newest first (admin only, by RLS). */
export async function listFeedKeys() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("data_feed_keys")
    .select("id, label, include_finance, created_at, revoked_at, last_used_at, uses")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** The tables a link can read, in the order teams see them. */
export const FEED_TABLES = [
  { path: "cases", label: "Cases", finance: false },
  { path: "pm-targets", label: "PM targets", finance: false },
  { path: "contractor-targets", label: "Contractor targets", finance: false },
  { path: "units", label: "Units", finance: false },
  { path: "monthly-figures", label: "Monthly figures", finance: true },
  { path: "product-counts", label: "Studied / paid per product", finance: true },
] as const;

/** When the last full copy was downloaded and by whom; null when none was noted. */
export async function getLastFullCopy(): Promise<FullCopyNote | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "full_copy_last")
    .maybeSingle();
  if (error) throw error;
  return readFullCopyNote(data?.value);
}

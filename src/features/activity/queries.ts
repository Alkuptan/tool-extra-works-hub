import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_PAGE_SIZE, type ActivityFilters, type ActivityKind } from "./schema";

export type ActivityEntry = {
  at: string;
  kind: ActivityKind;
  who: string | null;
  subject: string | null;
  caseId: string | null;
  unitId: string | null;
  area: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  changeId: string | null;
  revertable: boolean;
  reverted: boolean;
  isRevert: boolean;
};

/** A function argument left out means "not given"; the generated types want a string. */
const orNull = <T>(value: T | undefined) => (value ?? null) as unknown as T;

/** One page of the activity log, newest first. Admin only (the function refuses anyone else). */
export async function listActivity(
  filters: ActivityFilters,
): Promise<{ entries: ActivityEntry[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("activity_log", {
    p_from: orNull(filters.from),
    p_to: orNull(filters.to),
    p_person: orNull(filters.person),
    p_kind: orNull<string>(filters.kind),
    p_q: orNull(filters.q),
    p_limit: ACTIVITY_PAGE_SIZE,
    p_offset: (filters.page - 1) * ACTIVITY_PAGE_SIZE,
  });
  if (error) throw error;
  const rows = data ?? [];
  return {
    total: Number(rows[0]?.total ?? 0),
    entries: rows.map((r) => ({
      at: r.at,
      kind: r.kind as ActivityKind,
      who: r.who,
      subject: r.subject,
      caseId: r.case_id,
      unitId: r.unit_id,
      area: r.area,
      field: r.field,
      oldValue: r.old_value,
      newValue: r.new_value,
      note: r.note,
      changeId: r.change_id,
      revertable: r.revertable,
      reverted: r.reverted,
      isRevert: r.is_revert,
    })),
  };
}

/** Everyone with a sign-in, for the "by person" filter. */
export async function listPeople(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .order("full_name");
  if (error) throw error;
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email }));
}

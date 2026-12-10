import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { caseSource } from "@/features/cases/queries";
import { UNIT_PAGE_SIZE } from "./schema";

export type Unit = Tables<"units">;

export async function listUnits(filters: {
  q?: string;
  page?: number;
}): Promise<{ rows: Unit[]; total: number }> {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  let query = supabase
    .from("units")
    .select("*", { count: "exact" })
    .order("unit_code", { ascending: true })
    .range((page - 1) * UNIT_PAGE_SIZE, page * UNIT_PAGE_SIZE - 1);
  const text = filters.q?.replace(/[^\p{L}\p{N} \-_/]/gu, "").trim();
  if (text) query = query.or(`unit_code.ilike.*${text}*,project.ilike.*${text}*`);
  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: data, total: count ?? 0 };
}

export async function getUnit(id: string): Promise<Unit | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("units").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

/** The unit's cases the caller is allowed to see. */
export async function listUnitCases(unitCode: string) {
  const supabase = await createClient();
  const source = await caseSource();
  const { data, error } = await supabase
    .from(source)
    .select(
      "id, case_ref, scope_of_work, service, status, category, amount_before_vat_egp, poc_current, pm_names",
    )
    .eq("unit_code", unitCode)
    .order("invoice_date", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
}

export type UnitImport = Tables<"unit_imports"> & { uploader: string | null };

/** The latest applied unit-file uploads (admin only, by RLS). */
export async function listUnitImports(limit = 15): Promise<UnitImport[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("unit_imports")
    .select("*, profiles(full_name)")
    .not("applied_at", "is", null)
    .order("applied_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map(({ profiles, ...rest }) => ({
    ...rest,
    uploader: (profiles as { full_name: string | null } | null)?.full_name ?? null,
  }));
}

/**
 * What the client template starts from (admin only; others get nothing):
 * each unit that has a case or a client, with the unit's own client where
 * set, else what its cases say.
 */
export async function getUnitClientsSheet(): Promise<
  { unitCode: string; clientName: string; clientEmails: string; own: boolean }[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unit_clients_sheet");
  if (error) throw error;
  const rows = (data ?? []) as {
    unit_code: string;
    client_name: string | null;
    client_emails: string | null;
    own: boolean;
  }[];
  return rows.map((r) => ({
    unitCode: r.unit_code,
    clientName: r.client_name ?? "",
    clientEmails: r.client_emails ?? "",
    own: r.own,
  }));
}

/** A unit's own client record, found by its code (for the quick "client email" dialog). */
export async function getUnitClientByCode(unitCode: string | null): Promise<{
  id: string;
  unitCode: string;
  clientName: string | null;
  clientEmails: string | null;
} | null> {
  if (!unitCode?.trim()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("units")
    .select("id, unit_code, client_name, client_emails")
    .eq("unit_code", unitCode)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        id: data.id,
        unitCode: data.unit_code,
        clientName: data.client_name,
        clientEmails: data.client_emails,
      }
    : null;
}

/** What the unit dates sheet starts from (admin only; others get nothing). */
export async function getUnitDatesSheet(): Promise<{
  units: {
    unitCode: string;
    project: string;
    deliveryDate: string;
    readinessDate: string;
    handoverDate: string;
    legacy: boolean;
    cases: number;
  }[];
  missing: { unitCode: string; cases: number }[];
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("unit_dates_sheet");
  if (error) throw error;
  const sheet = (data ?? { units: [], missing: [] }) as {
    units: {
      unit_code: string;
      project: string | null;
      delivery_date: string | null;
      readiness_date: string | null;
      handover_date: string | null;
      legacy: boolean;
      cases: number;
    }[];
    missing: { unit_code: string; cases: number }[];
  };
  return {
    units: sheet.units.map((u) => ({
      unitCode: u.unit_code,
      project: u.project ?? "",
      deliveryDate: u.delivery_date ?? "",
      readinessDate: u.readiness_date ?? "",
      handoverDate: u.handover_date ?? "",
      legacy: u.legacy,
      cases: Number(u.cases ?? 0),
    })),
    missing: sheet.missing.map((m) => ({ unitCode: m.unit_code, cases: Number(m.cases ?? 0) })),
  };
}

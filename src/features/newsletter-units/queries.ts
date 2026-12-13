import "server-only";

/**
 * Reads for newsletter units: the hub's units and cases, seen through
 * `newsletter_quotations` / `newsletter_unit_index` (migration 0017), plus the
 * owner's per-unit settings (`newsletter_units`), schedules and photos.
 *
 * Every query runs through the RLS-scoped server client: a project manager
 * simply does not get other people's cases or units back.
 *
 * The shapes below keep the names the newsletter engine was written against
 * (a unit with `quotations`, `unit_photos`…), so the rendering code did not
 * have to change when the follow-up sheet was replaced by the register.
 */

import { createClient } from "@/lib/supabase/server";
import { caseSource } from "@/features/cases/queries";
import type { Database, Json, Tables } from "@/lib/supabase/database.types";
import { suggestDisplayName } from "@/lib/newsletter/display-name";
import { naturalCompare } from "@/lib/sort";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type QuotationView = Database["public"]["Views"]["newsletter_quotations"]["Row"];

export type Delivery = "after_delivery" | "before_delivery";
export type PhotoRow = Tables<"unit_photos">;
export type ScheduleRow = Tables<"gantt_schedules">;

/** One case, as the newsletter sees it. */
export type QuotationRow = {
  id: string;
  unit_id: string;
  case_ref: string;
  quote_number: string;
  invoice_number: string | null;
  invoice_value: number;
  scope_of_work: string;
  /** 0–1, the PMs' current POC */
  progress: number;
  planned_start_date: string | null;
  max_contractual_date: string | null;
  /** "Not Started" / "In Progress" / "Hold" / "Completed", from the case status */
  project_status: string;
  notes: string | null;
  include_in_newsletter: boolean;
  stream: Delivery;
  zone: string | null;
  client_name: string | null;
  client_email: string | null;
  assigned_pm: string | null;
  bd_window_start: string | null;
  bd_expected_finish: string | null;
  contractual_delivery_date: string | null;
  bd_status: string | null;
  /** The invoice total in US dollars; null when it was invoiced in LE. */
  amount_usd: number | null;
};

/** A unit with a newsletter: the hub's unit plus the owner's settings, resolved. */
export type UnitRow = {
  id: string;
  unit_code: string;
  zone: string;
  /** After Delivery when any of its cases is; otherwise Before Delivery. */
  delivery: Delivery;
  assigned_pm: string | null;
  /** What the newsletter prints: the saved name, else the suggested one. */
  display_name: string;
  display_name_saved: string | null;
  /** The saved client line, else the cases' client names. */
  client_name: string | null;
  client_name_saved: string | null;
  client_emails: string | null;
  client_emails_saved: string | null;
  client_titles: Json;
  client_shown: string[] | null;
  onedrive_folder_url: string | null;
  stage_override: Database["public"]["Enums"]["nl_stage"] | null;
  concerns_override: Json | null;
  design_overrides: Json | null;
  patch: string | null;
  patch_changed_at: string | null;
  schedule_plan: string | null;
  /** Two photos on the photo layout: null / "stacked", or "side_by_side". */
  photo_split: string | null;
  paused_until: string | null;
  /** The newsletter is on hold (a mark on the newsletter only), with this reason. */
  hold_reason: string | null;
  hold_since: string | null;
  thread_message_id: string | null;
  thread_message_at: string | null;
  poc_override: number | null;
  created_at: string;
  updated_at: string;
};

/** A unit with everything needed to render its newsletter. */
export type UnitDetail = UnitRow & {
  quotations: (QuotationRow & {
    gantt_schedules: (ScheduleRow & { gantt_activities: Tables<"gantt_activities">[] }) | null;
  })[];
  unit_photos: PhotoRow[];
};

/** A list card: enough to judge whether a unit is ready to send. */
export type UnitSummary = UnitRow & {
  quotations: (QuotationRow & {
    gantt_schedules: Pick<ScheduleRow, "id" | "source_start_date" | "source_finish_date"> | null;
  })[];
  unit_photos: Pick<PhotoRow, "id" | "is_selected">[];
  edition_units: { edition_id: string; sent_at: string | null; exported_at: string | null }[];
};

const PAGE = 1000;

/** Read every row of a query, a page at a time (the API returns 1,000 at most). */
export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/** Split a list into pieces for `.in()` filters, which go in the URL. */
function chunks<T>(items: T[], size = 150): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function toQuotation(row: QuotationView): QuotationRow {
  return {
    id: row.id!,
    unit_id: row.unit_id!,
    case_ref: row.case_ref ?? "",
    quote_number: row.quote_number ?? row.case_ref ?? "",
    invoice_number: row.invoice_number,
    invoice_value: Number(row.invoice_value ?? 0),
    scope_of_work: row.scope_of_work ?? "",
    progress: Number(row.progress ?? 0),
    planned_start_date: row.planned_start_date,
    max_contractual_date: row.max_contractual_date,
    project_status: row.project_status ?? "",
    notes: row.notes,
    include_in_newsletter: row.include_in_newsletter ?? false,
    stream: (row.stream ?? "after_delivery") as Delivery,
    zone: row.zone,
    client_name: row.client_name,
    client_email: row.client_email,
    assigned_pm: row.assigned_pm,
    bd_window_start: row.bd_window_start,
    bd_expected_finish: row.bd_expected_finish,
    contractual_delivery_date: row.contractual_delivery_date,
    bd_status: row.bd_status,
    amount_usd:
      row.amount_usd === null || row.amount_usd === undefined ? null : Number(row.amount_usd),
  };
}

function distinctJoined(values: (string | null)[], separator: string): string | null {
  const seen = new Map<string, string>();
  for (const value of values) {
    for (const part of (value ?? "").split(/[;/]/)) {
      const clean = part.trim().replace(/\s+/g, " ");
      if (clean) seen.set(clean.toLocaleLowerCase(), clean);
    }
  }
  return seen.size > 0 ? [...seen.values()].join(separator) : null;
}

/** The PM covering the most money on the unit's cases. */
function mainPm(quotations: QuotationRow[]): string | null {
  const money = new Map<string, number>();
  for (const q of quotations) {
    if (!q.assigned_pm) continue;
    money.set(q.assigned_pm, (money.get(q.assigned_pm) ?? 0) + q.invoice_value + 1e-9);
  }
  let best: string | null = null;
  for (const [name, value] of money) if (best === null || value > money.get(best)!) best = name;
  return best;
}

function toUnitRow(
  index: { unit_id: string; unit_code: string; project: string | null; zone: string | null },
  quotations: QuotationRow[],
  saved: Tables<"newsletter_units"> | undefined,
): UnitRow {
  const zone = index.zone ?? index.project ?? "";
  const derivedClients = distinctJoined(
    quotations.map((q) => q.client_name),
    "; ",
  );
  const derivedEmails = distinctJoined(
    quotations.map((q) => q.client_email),
    "; ",
  );
  return {
    id: index.unit_id,
    unit_code: index.unit_code,
    zone,
    delivery: quotations.some((q) => q.stream === "after_delivery")
      ? "after_delivery"
      : "before_delivery",
    assigned_pm: mainPm(quotations),
    display_name: saved?.display_name ?? suggestDisplayName(index.unit_code, zone),
    display_name_saved: saved?.display_name ?? null,
    client_name: saved?.client_name ?? derivedClients,
    client_name_saved: saved?.client_name ?? null,
    client_emails: saved?.client_emails ?? derivedEmails,
    client_emails_saved: saved?.client_emails ?? null,
    client_titles: saved?.client_titles ?? {},
    client_shown: saved?.client_shown ?? null,
    onedrive_folder_url: saved?.onedrive_folder_url ?? null,
    stage_override: saved?.stage_override ?? null,
    concerns_override: saved?.concerns_override ?? null,
    design_overrides: saved?.design_overrides ?? null,
    patch: saved?.patch ?? null,
    patch_changed_at: saved?.patch_changed_at ?? null,
    schedule_plan: saved?.schedule_plan ?? null,
    photo_split: saved?.photo_split ?? null,
    paused_until: saved?.paused_until ?? null,
    hold_reason: saved?.hold_reason ?? null,
    hold_since: saved?.hold_since ?? null,
    thread_message_id: saved?.thread_message_id ?? null,
    thread_message_at: saved?.thread_message_at ?? null,
    poc_override:
      saved?.poc_override === null || saved?.poc_override === undefined
        ? null
        : Number(saved.poc_override),
    created_at: saved?.created_at ?? new Date(0).toISOString(),
    updated_at: saved?.updated_at ?? new Date(0).toISOString(),
  };
}

export interface UnitFilters {
  zone?: string;
  /** Match against the unit's PM. */
  assignedPm?: string;
  /** Free text over unit code, display name and client name. */
  search?: string;
  delivery?: Delivery;
}

/**
 * Which pair of views a list reads (plan 054 step 4): the ones over the saved
 * case figures when the caller's are up to date, the calculated ones if not.
 * Asked once per screen read, then passed to each loader.
 */
async function newsletterViews() {
  const saved = (await caseSource()) === "case_saved";
  return {
    quotations: saved ? "newsletter_quotations_saved" : "newsletter_quotations",
    index: saved ? "newsletter_unit_index_saved" : "newsletter_unit_index",
  } as const;
}
type NewsletterViews = ReturnType<typeof newsletterViews>;

async function loadIndex(supabase: Supabase, source: NewsletterViews, unitIds?: string[]) {
  const views = await source;
  if (unitIds) {
    const rows = [];
    for (const ids of chunks(unitIds)) {
      const { data, error } = await supabase
        .from(views.index)
        .select("unit_id, unit_code, project, zone")
        .in("unit_id", ids);
      if (error) throw error;
      rows.push(...(data ?? []));
    }
    return rows;
  }
  return readAll((from, to) =>
    supabase
      .from(views.index)
      .select("unit_id, unit_code, project, zone")
      .order("unit_code")
      .range(from, to),
  );
}

async function loadQuotations(supabase: Supabase, source: NewsletterViews, unitIds?: string[]) {
  const views = await source;
  const columns =
    "id, unit_id, case_ref, quote_number, invoice_number, invoice_value, scope_of_work, progress, planned_start_date, max_contractual_date, project_status, notes, include_in_newsletter, stream, zone, client_name, client_email, assigned_pm, bd_window_start, bd_expected_finish, contractual_delivery_date, bd_status, amount_usd";
  if (unitIds) {
    const rows: QuotationView[] = [];
    for (const ids of chunks(unitIds)) {
      const { data, error } = await supabase
        .from(views.quotations)
        .select(columns)
        .in("unit_id", ids);
      if (error) throw error;
      rows.push(...((data ?? []) as QuotationView[]));
    }
    return rows.map(toQuotation);
  }
  const rows = await readAll<QuotationView>(
    (from, to) =>
      supabase
        .from(views.quotations)
        .select(columns)
        .order("id")
        .range(from, to) as unknown as PromiseLike<{
        data: QuotationView[] | null;
        error: unknown;
      }>,
  );
  return rows.map(toQuotation);
}

function groupBy<T, K>(rows: T[], key: (row: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = out.get(k);
    if (list) list.push(row);
    else out.set(k, [row]);
  }
  return out;
}

function quoteOrder(a: QuotationRow, b: QuotationRow) {
  return naturalCompare(a.quote_number, b.quote_number);
}

function matches(unit: UnitRow, filters: UnitFilters): boolean {
  const same = (a: string | null, b: string) =>
    (a ?? "").trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  if (filters.zone && !same(unit.zone, filters.zone)) return false;
  if (filters.delivery && unit.delivery !== filters.delivery) return false;
  if (filters.assignedPm) {
    const names = (unit.assigned_pm ?? "").split(" / ");
    if (!names.some((n) => same(n, filters.assignedPm!))) return false;
  }
  if (filters.search) {
    const term = filters.search.trim().toLocaleLowerCase();
    const hay = [unit.unit_code, unit.display_name, unit.client_name ?? ""]
      .join(" ")
      .toLocaleLowerCase();
    if (!hay.includes(term)) return false;
  }
  return true;
}

/** Units visible to the signed-in person, in display-name order. */
export async function listUnits(filters: UnitFilters = {}): Promise<UnitSummary[]> {
  const supabase = await createClient();
  const source = newsletterViews();
  const [index, quotations, settings, schedules, photos, editionUnits] = await Promise.all([
    loadIndex(supabase, source),
    loadQuotations(supabase, source),
    readAll((from, to) =>
      supabase.from("newsletter_units").select("*").order("unit_id").range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("gantt_schedules")
        .select("id, case_id, source_start_date, source_finish_date")
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase.from("unit_photos").select("id, unit_id, is_selected").order("id").range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("edition_units")
        .select("unit_id, edition_id, sent_at, exported_at")
        .order("id")
        .range(from, to),
    ),
  ]);

  const byUnit = groupBy(quotations, (q) => q.unit_id);
  const savedBy = new Map(settings.map((s) => [s.unit_id, s]));
  const scheduleBy = new Map(schedules.map((s) => [s.case_id, s]));
  const photosBy = groupBy(photos, (p) => p.unit_id);
  const editionsBy = groupBy(editionUnits, (e) => e.unit_id);

  const units: UnitSummary[] = [];
  for (const row of index) {
    if (!row.unit_id || !row.unit_code) continue;
    const qs = (byUnit.get(row.unit_id) ?? []).sort(quoteOrder);
    if (qs.length === 0) continue;
    const unit = toUnitRow(
      { unit_id: row.unit_id, unit_code: row.unit_code, project: row.project, zone: row.zone },
      qs,
      savedBy.get(row.unit_id),
    );
    if (!matches(unit, filters)) continue;
    units.push({
      ...unit,
      quotations: qs.map((q) => {
        const s = scheduleBy.get(q.id);
        return {
          ...q,
          gantt_schedules: s
            ? {
                id: s.id,
                source_start_date: s.source_start_date,
                source_finish_date: s.source_finish_date,
              }
            : null,
        };
      }),
      unit_photos: (photosBy.get(row.unit_id) ?? []).map((p) => ({
        id: p.id,
        is_selected: p.is_selected,
      })),
      edition_units: (editionsBy.get(row.unit_id) ?? []).map((e) => ({
        edition_id: e.edition_id,
        sent_at: e.sent_at,
        exported_at: e.exported_at,
      })),
    });
  }
  return units.sort((a, b) => a.display_name.localeCompare(b.display_name));
}

/** Several units with everything needed to render them (batch export, What changed). */
export async function getUnits(ids: string[]): Promise<UnitDetail[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const source = newsletterViews();
  const [index, quotations] = await Promise.all([
    loadIndex(supabase, source, ids),
    loadQuotations(supabase, source, ids),
  ]);
  const caseIds = quotations.map((q) => q.id);
  const settings: Tables<"newsletter_units">[] = [];
  const photos: PhotoRow[] = [];
  const schedules: (ScheduleRow & { gantt_activities: Tables<"gantt_activities">[] })[] = [];
  for (const part of chunks(ids)) {
    const [s, p] = await Promise.all([
      supabase.from("newsletter_units").select("*").in("unit_id", part),
      supabase.from("unit_photos").select("*").in("unit_id", part),
    ]);
    if (s.error) throw s.error;
    if (p.error) throw p.error;
    settings.push(...(s.data ?? []));
    photos.push(...(p.data ?? []));
  }
  for (const part of chunks(caseIds)) {
    const { data, error } = await supabase
      .from("gantt_schedules")
      .select("*, gantt_activities(*)")
      .in("case_id", part);
    if (error) throw error;
    schedules.push(...(data ?? []));
  }

  const byUnit = groupBy(quotations, (q) => q.unit_id);
  const savedBy = new Map(settings.map((s) => [s.unit_id, s]));
  const scheduleBy = new Map(schedules.map((s) => [s.case_id, s]));
  const photosBy = groupBy(photos, (p) => p.unit_id);

  const out: UnitDetail[] = [];
  for (const row of index) {
    if (!row.unit_id || !row.unit_code) continue;
    const qs = (byUnit.get(row.unit_id) ?? []).sort(quoteOrder);
    if (qs.length === 0) continue;
    out.push({
      ...toUnitRow(
        { unit_id: row.unit_id, unit_code: row.unit_code, project: row.project, zone: row.zone },
        qs,
        savedBy.get(row.unit_id),
      ),
      quotations: qs.map((q) => ({ ...q, gantt_schedules: scheduleBy.get(q.id) ?? null })),
      unit_photos: photosBy.get(row.unit_id) ?? [],
    });
  }
  return out;
}

/** One unit with its cases, schedules and photos, or null (not found or not visible). */
export async function getUnit(id: string): Promise<UnitDetail | null> {
  const [unit] = await getUnits([id]);
  return unit ?? null;
}

/**
 * When this unit's newsletter has gone out, across every cycle.
 */
export async function unitSentDates(unitId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("edition_units")
    .select("sent_at")
    .eq("unit_id", unitId)
    .not("sent_at", "is", null);
  if (error) throw error;
  return (data ?? []).map((row) => row.sent_at).filter((value): value is string => Boolean(value));
}

/** Whether this unit is already ticked as sent for the cycle in progress. */
export async function unitSentThisCycle(unitId: string, editionId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("edition_units")
    .select("sent_at")
    .eq("unit_id", unitId)
    .eq("edition_id", editionId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.sent_at);
}

/** The zones, PMs and patches present, for the filters. */
export async function listUnitFacets(): Promise<{
  zones: string[];
  pms: string[];
  patches: string[];
}> {
  const supabase = await createClient();
  const views = await newsletterViews();
  const [index, settings] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from(views.index)
        .select("zone, project, assigned_pm")
        .order("unit_id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase.from("newsletter_units").select("patch").order("unit_id").range(from, to),
    ),
  ]);

  const zones = new Map<string, string>();
  const pms = new Map<string, string>();
  const patches = new Set<string>();
  for (const row of index) {
    const zone = (row.zone ?? row.project)?.trim();
    if (zone) zones.set(zone.toLocaleLowerCase(), zone);
    for (const name of (row.assigned_pm ?? "").split(" / ")) {
      const pm = name.trim();
      if (pm) pms.set(pm.toLocaleLowerCase(), pm);
    }
  }
  for (const row of settings) {
    const patch = row.patch?.trim();
    if (patch) patches.add(patch);
  }
  return {
    zones: [...zones.values()].sort((a, b) => a.localeCompare(b)),
    pms: [...pms.values()].sort((a, b) => a.localeCompare(b)),
    patches: [...patches].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  };
}

/**
 * Today's cycle, which supplies the footer label and is what "sent" is
 * recorded against. Nobody opens cycles: the database makes the day's edition
 * the first time it is asked for (0027 todays_edition).
 */
export async function latestEdition(): Promise<Tables<"editions"> | null> {
  const supabase = await createClient();
  const { data: id, error: idError } = await supabase.rpc("todays_edition");
  if (idError) throw idError;
  const { data, error } = await supabase.from("editions").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * May the signed-in person change this unit's newsletter? Asked of the
 * database (`can_write_nl_unit`), the same rule RLS applies.
 */
export async function canWriteUnitNow(unitId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("can_write_nl_unit", { p_unit_id: unitId });
  if (error) throw error;
  return data === true;
}

/** Display name and code for some units (saved name, else the suggested one). */
export async function unitNames(
  ids: string[],
): Promise<Map<string, { displayName: string; unitCode: string }>> {
  const out = new Map<string, { displayName: string; unitCode: string }>();
  if (ids.length === 0) return out;
  const supabase = await createClient();
  for (const part of chunks([...new Set(ids)])) {
    const [units, saved] = await Promise.all([
      supabase.from("units").select("id, unit_code, project").in("id", part),
      supabase.from("newsletter_units").select("unit_id, display_name").in("unit_id", part),
    ]);
    if (units.error) throw units.error;
    if (saved.error) throw saved.error;
    const savedBy = new Map((saved.data ?? []).map((s) => [s.unit_id, s.display_name]));
    for (const u of units.data ?? []) {
      out.set(u.id, {
        unitCode: u.unit_code,
        displayName: savedBy.get(u.id) ?? suggestDisplayName(u.unit_code, u.project ?? ""),
      });
    }
  }
  return out;
}

/** Space used in file storage, per bucket (admin only — the function refuses others). */
export async function storageUsage(): Promise<{ bucket: string; files: number; bytes: number }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("storage_usage");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    bucket: row.bucket,
    files: Number(row.files),
    bytes: Number(row.bytes),
  }));
}

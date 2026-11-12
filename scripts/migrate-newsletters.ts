/**
 * One-off move of Unit Newsletter Studio's data into the hub (roadmap item 9,
 * docs/SPEC.md thing 17, plan 010).
 *
 *   source  — the old newsletter tool's project: NEWSLETTER_SOURCE_URL and
 *             NEWSLETTER_SOURCE_SECRET_KEY (in .env.newsletter-source, never
 *             committed). Read only: nothing is written there.
 *   target  — the hub: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY from the
 *             env file the pnpm script loads (.env.local or .env.production.local).
 *
 * Without --apply it only reports what it would do. With --apply it writes,
 * and can be run again safely: every write is an upsert on a stable key, and
 * photo ids are kept so the frozen editions still point at their photos.
 *
 * Matching: units by unit code (ignoring case and outer spaces); quotations
 * to cases on the same unit by invoice number, then by quotation ID. People
 * by email. Anything that cannot be matched is listed, never silently dropped.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}.`);
    process.exit(1);
  }
  return value;
}

const options = { auth: { autoRefreshToken: false, persistSession: false } };
const source = createClient(
  env("NEWSLETTER_SOURCE_URL"),
  env("NEWSLETTER_SOURCE_SECRET_KEY"),
  options,
);
const target = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), options);

type Row = Record<string, unknown>;

async function readAll(db: SupabaseClient, table: string, columns = "*"): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .order(table === "newsletter_templates" ? "kind" : "id")
      .range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 1000) return out;
  }
}

const key = (value: unknown) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const str = (value: unknown) => (value === null || value === undefined ? null : String(value));

function chunks<T>(items: T[], size = 500): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function upsert(table: string, rows: Row[], onConflict: string) {
  if (!APPLY || rows.length === 0) return;
  for (const part of chunks(rows)) {
    const { error } = await target.from(table).upsert(part, { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function main() {
  console.log(APPLY ? "Moving the newsletter data (writing)." : "Dry run: nothing is written.");

  // ---------------------------------------------------------------- read
  const [
    oldUnits,
    oldQuotes,
    oldSchedules,
    oldActivities,
    oldPhotos,
    oldEditions,
    oldEditionUnits,
    oldTemplates,
    oldMail,
    oldRouting,
    oldProfiles,
  ] = await Promise.all([
    readAll(source, "units"),
    readAll(source, "quotations"),
    readAll(source, "gantt_schedules"),
    readAll(source, "gantt_activities"),
    readAll(source, "unit_photos"),
    readAll(source, "editions"),
    readAll(source, "edition_units"),
    readAll(source, "newsletter_templates"),
    readAll(source, "mail_settings"),
    readAll(source, "pm_mail_routing"),
    readAll(source, "profiles", "id, email, created_at"),
  ]);
  const [hubUnits, hubCases, hubProfiles] = await Promise.all([
    readAll(target, "units", "id, unit_code, created_at"),
    readAll(
      target,
      "cases",
      "id, unit_code, quotation_id, invoice_id, client_name, client_email, created_at",
    ),
    readAll(target, "profiles", "id, email, role, created_at"),
  ]);
  console.log(
    `Old tool: ${oldUnits.length} units, ${oldQuotes.length} quotations, ${oldSchedules.length} timelines, ` +
      `${oldPhotos.length} photos, ${oldEditions.length} cycles, ${oldEditionUnits.length} cycle entries.`,
  );

  // ---------------------------------------------------------------- match
  // Same rule as unit_id_for_code (0017): exact code, else a code that differs
  // only by punctuation when it points to exactly one unit.
  const exactCode = new Map(hubUnits.map((u) => [key(u.unit_code), String(u.id)]));
  const loose = (code: unknown) =>
    String(code ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const looseCode = new Map<string, string[]>();
  for (const u of hubUnits)
    looseCode.set(loose(u.unit_code), [...(looseCode.get(loose(u.unit_code)) ?? []), String(u.id)]);
  const hubUnitByCode = {
    get: (code: string) =>
      exactCode.get(code) ??
      (looseCode.get(loose(code))?.length === 1 ? looseCode.get(loose(code))![0] : undefined),
  };
  const casesByUnit = new Map<string, Row[]>();
  for (const c of hubCases) {
    const unitId = hubUnitByCode.get(key(c.unit_code));
    if (!unitId) continue;
    const list = casesByUnit.get(unitId) ?? [];
    list.push(c);
    casesByUnit.set(unitId, list);
  }

  const unitMap = new Map<string, string>(); // old unit id -> hub unit id
  const unmatchedUnits: string[] = [];
  // Second chance for a code typed differently in the old sheet ("JV-06
  // Joubal 1"): its invoices, then its quotations, must all lead to one hub unit.
  const unitOfInvoice = new Map<string, Set<string>>();
  const unitOfQuote = new Map<string, Set<string>>();
  for (const [unitId, cases] of casesByUnit) {
    for (const c of cases) {
      for (const [map, value] of [
        [unitOfInvoice, c.invoice_id],
        [unitOfQuote, c.quotation_id],
      ] as const) {
        if (!value) continue;
        const set = map.get(key(value)) ?? new Set<string>();
        set.add(unitId);
        map.set(key(value), set);
      }
    }
  }
  const matchedByNumbers: string[] = [];
  for (const u of oldUnits) {
    const hubId = hubUnitByCode.get(key(u.unit_code));
    if (hubId) {
      unitMap.set(String(u.id), hubId);
      continue;
    }
    const candidates = new Set<string>();
    for (const q of oldQuotes.filter((x) => x.unit_id === u.id)) {
      const byInvoice = q.invoice_number ? unitOfInvoice.get(key(q.invoice_number)) : undefined;
      const found = byInvoice?.size === 1 ? byInvoice : unitOfQuote.get(key(q.quote_number));
      if (found?.size === 1) candidates.add([...found][0]!);
    }
    if (candidates.size === 1) {
      const id = [...candidates][0]!;
      unitMap.set(String(u.id), id);
      const code = hubUnits.find((h) => h.id === id)?.unit_code;
      matchedByNumbers.push(`${u.unit_code} → ${code}`);
    } else unmatchedUnits.push(String(u.unit_code));
  }

  const quoteMap = new Map<string, string>(); // old quotation id -> hub case id
  const unmatchedQuotes: string[] = [];
  for (const q of oldQuotes) {
    const hubUnit = unitMap.get(String(q.unit_id));
    const cases = hubUnit ? (casesByUnit.get(hubUnit) ?? []) : [];
    const byInvoice = q.invoice_number
      ? cases.find((c) => key(c.invoice_id) === key(q.invoice_number))
      : undefined;
    const byQuote = cases.find((c) => key(c.quotation_id) === key(q.quote_number));
    const match = byInvoice ?? byQuote;
    if (match) quoteMap.set(String(q.id), String(match.id));
    else {
      const unit = oldUnits.find((u) => u.id === q.unit_id);
      unmatchedQuotes.push(`${unit?.unit_code ?? "?"} quotation ${q.quote_number}`);
    }
  }

  const hubProfileByEmail = new Map(hubProfiles.map((p) => [key(p.email), String(p.id)]));
  const fallbackAdmin = String(hubProfiles.find((p) => p.role === "admin")?.id ?? "");
  const personMap = new Map<string, string>();
  for (const p of oldProfiles) {
    const hubId = hubProfileByEmail.get(key(p.email));
    if (hubId) personMap.set(String(p.id), hubId);
  }
  const person = (oldId: unknown) => (oldId ? (personMap.get(String(oldId)) ?? null) : null);

  // ---------------------------------------------------------------- per-unit settings
  const clientsOf = (hubUnitId: string, field: "client_name" | "client_email") =>
    [...new Set((casesByUnit.get(hubUnitId) ?? []).map((c) => key(c[field])).filter(Boolean))]
      .sort()
      .join(";");
  const sameClients = (a: unknown, hubUnitId: string, field: "client_name" | "client_email") =>
    [
      ...new Set(
        String(a ?? "")
          .split(/[;/]/)
          .map(key)
          .filter(Boolean),
      ),
    ]
      .sort()
      .join(";") === clientsOf(hubUnitId, field);

  const settings: Row[] = [];
  for (const u of oldUnits) {
    const unitId = unitMap.get(String(u.id));
    if (!unitId) continue;
    settings.push({
      unit_id: unitId,
      display_name: str(u.display_name),
      // Kept only where the old tool's text differs from what the cases say,
      // so the line keeps following the register otherwise.
      client_name:
        u.client_name && !sameClients(u.client_name, unitId, "client_name") ? u.client_name : null,
      client_emails:
        u.client_emails && !sameClients(u.client_emails, unitId, "client_email")
          ? u.client_emails
          : null,
      client_titles: u.client_titles ?? {},
      client_shown: u.client_shown ?? null,
      onedrive_folder_url: u.onedrive_folder_url ?? null,
      stage_override: u.stage_override ?? null,
      concerns_override: u.concerns_override ?? null,
      design_overrides: u.design_overrides ?? null,
      patch: u.patch ?? null,
      patch_changed_at: u.patch_changed_at ?? null,
      schedule_plan: u.schedule_plan ?? null,
      paused_until: u.paused_until ?? null,
      thread_message_id: u.thread_message_id ?? null,
      thread_message_at: u.thread_message_at ?? null,
      poc_override: u.poc_override ?? null,
    });
  }
  // Two old rows for one hub unit (After and Before Delivery): the last edited wins.
  const settingsByUnit = new Map<string, Row>();
  for (const s of settings) settingsByUnit.set(String(s.unit_id), s);
  await upsert("newsletter_units", [...settingsByUnit.values()], "unit_id");

  // ---------------------------------------------------------------- ticks and timelines
  const ticks = new Map<string, Row>();
  for (const q of oldQuotes) {
    const caseId = quoteMap.get(String(q.id));
    if (caseId) ticks.set(caseId, { case_id: caseId, include: Boolean(q.include_in_newsletter) });
  }
  await upsert("newsletter_case_ticks", [...ticks.values()], "case_id");

  const scheduleRows: Row[] = [];
  const scheduleIdMap = new Map<string, string>();
  const takenCases = new Set<string>();
  let timelinesSkipped = 0;
  for (const s of oldSchedules) {
    const caseId = quoteMap.get(String(s.quotation_id));
    if (!caseId || takenCases.has(caseId)) {
      timelinesSkipped += 1;
      continue;
    }
    takenCases.add(caseId);
    scheduleIdMap.set(String(s.id), String(s.id));
    scheduleRows.push({
      id: s.id,
      case_id: caseId,
      row_label: s.row_label ?? "",
      source_start_date: s.source_start_date ?? null,
      source_finish_date: s.source_finish_date ?? null,
    });
  }
  // One timeline per case: a case that already has one in the hub keeps its
  // row, and the old bars replace its bars.
  if (APPLY) {
    for (const part of chunks(scheduleRows)) {
      const { data, error } = await target
        .from("gantt_schedules")
        .upsert(
          part.map((row) => ({
            case_id: row.case_id,
            row_label: row.row_label,
            source_start_date: row.source_start_date,
            source_finish_date: row.source_finish_date,
          })),
          { onConflict: "case_id" },
        )
        .select("id, case_id");
      if (error) throw new Error(`gantt_schedules: ${error.message}`);
      const idByCase = new Map((data ?? []).map((r) => [String(r.case_id), String(r.id)]));
      for (const row of part) scheduleIdMap.set(String(row.id), idByCase.get(String(row.case_id))!);
    }
    const { error } = await target
      .from("gantt_activities")
      .delete()
      .in("schedule_id", [...new Set(scheduleIdMap.values())]);
    if (error) throw new Error(`gantt_activities: ${error.message}`);
  }
  const activityRows = oldActivities
    .filter((a) => scheduleIdMap.has(String(a.schedule_id)))
    .map((a) => ({
      id: a.id,
      schedule_id: scheduleIdMap.get(String(a.schedule_id)),
      name: a.name,
      start_date: a.start_date,
      finish_date: a.finish_date,
      tone: a.tone,
      sort_order: a.sort_order,
    }));
  await upsert("gantt_activities", activityRows, "id");

  // ---------------------------------------------------------------- photos (files copied, ids kept)
  let photosCopied = 0;
  let bytesCopied = 0;
  let photosSkipped = 0;
  const photoRows: Row[] = [];
  for (const p of oldPhotos) {
    const unitId = unitMap.get(String(p.unit_id));
    if (!unitId) {
      photosSkipped += 1;
      continue;
    }
    let storagePath: string | null = null;
    if (p.storage_path) {
      const fileName = String(p.storage_path).split("/").slice(1).join("/") || `${p.id}.jpg`;
      storagePath = `${unitId}/${fileName}`;
      if (APPLY) {
        const { data: file, error } = await source.storage
          .from("unit-photos")
          .download(String(p.storage_path));
        if (error || !file) {
          console.warn(
            `  photo ${p.id}: could not read the old file (${error?.message ?? "missing"})`,
          );
          photosSkipped += 1;
          continue;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const { error: upError } = await target.storage
          .from("unit-photos")
          .upload(storagePath, bytes, { contentType: file.type || "image/jpeg", upsert: true });
        if (upError) throw new Error(`photo ${p.id}: ${upError.message}`);
        bytesCopied += bytes.byteLength;
      }
      photosCopied += 1;
    }
    photoRows.push({
      id: p.id,
      unit_id: unitId,
      source_url: p.source_url ?? null,
      storage_path: storagePath,
      description: p.description ?? "",
      taken_at: p.taken_at ?? null,
      is_selected: Boolean(p.is_selected),
      sort_order: p.sort_order ?? 0,
      created_at: p.created_at,
    });
  }
  await upsert("unit_photos", photoRows, "id");

  // ---------------------------------------------------------------- cycles
  await upsert(
    "editions",
    oldEditions.map((e) => ({
      id: e.id,
      footer_label: e.footer_label,
      footer_date: e.footer_date,
      status: e.status,
      created_by: person(e.created_by) ?? fallbackAdmin,
      created_at: e.created_at,
    })),
    "id",
  );
  let entriesSkipped = 0;
  const entryRows: Row[] = [];
  for (const eu of oldEditionUnits) {
    const unitId = unitMap.get(String(eu.unit_id));
    if (!unitId) {
      entriesSkipped += 1;
      continue;
    }
    entryRows.push({
      id: eu.id,
      edition_id: eu.edition_id,
      unit_id: unitId,
      snapshot: eu.snapshot ?? null,
      exported_at: eu.exported_at ?? null,
      sent_at: eu.sent_at ?? null,
      sent_by: person(eu.sent_by),
    });
  }
  await upsert("edition_units", entryRows, "id");

  // ---------------------------------------------------------------- designs and email
  await upsert(
    "newsletter_templates",
    oldTemplates.map((t) => ({ kind: t.kind, overrides: t.overrides ?? {} })),
    "kind",
  );
  const mail = oldMail[0];
  if (mail) {
    await upsert(
      "mail_settings",
      [
        {
          id: true,
          subject_template: mail.subject_template,
          body_template: mail.body_template,
          always_cc: mail.always_cc ?? [],
          image_width_px: mail.image_width_px ?? 500,
          signature_html: mail.signature_html ?? null,
        },
      ],
      "id",
    );
  }
  if (APPLY) {
    // The unique key is on lower(trim(pm_name)), which an upsert cannot name.
    const existing = await readAll(target, "pm_mail_routing", "id, pm_name");
    const existingBy = new Map(existing.map((r) => [key(r.pm_name), String(r.id)]));
    for (const r of oldRouting) {
      const id = existingBy.get(key(r.pm_name));
      const { error } = id
        ? await target
            .from("pm_mail_routing")
            .update({ cc_emails: r.cc_emails ?? [] })
            .eq("id", id)
        : await target
            .from("pm_mail_routing")
            .insert({ pm_name: String(r.pm_name).trim(), cc_emails: r.cc_emails ?? [] });
      if (error) throw new Error(`pm_mail_routing: ${error.message}`);
    }
  }

  // ---------------------------------------------------------------- report
  console.log("");
  console.log(`Units matched: ${unitMap.size} of ${oldUnits.length}.`);
  if (matchedByNumbers.length)
    console.log(`  Matched by their invoice / quotation numbers: ${matchedByNumbers.join(", ")}`);
  if (unmatchedUnits.length)
    console.log(`  Not in the hub's unit list: ${unmatchedUnits.join(", ")}`);
  console.log(`Quotations matched to cases: ${quoteMap.size} of ${oldQuotes.length}.`);
  if (unmatchedQuotes.length) console.log(`  No matching case: ${unmatchedQuotes.join("; ")}`);
  console.log(`Unit settings: ${settingsByUnit.size}. Ticks: ${ticks.size}.`);
  console.log(
    `Timelines: ${scheduleRows.length} (${activityRows.length} bars); not moved: ${timelinesSkipped}.`,
  );
  console.log(
    `Photos: ${photoRows.length} (${photosCopied} files${APPLY ? `, ${(bytesCopied / 1024 / 1024).toFixed(1)} MB copied` : ""}); not moved: ${photosSkipped}.`,
  );
  console.log(
    `Cycles: ${oldEditions.length}; cycle entries: ${entryRows.length}; not moved: ${entriesSkipped}.`,
  );
  console.log(
    `Designs: ${oldTemplates.length}; email settings: ${mail ? 1 : 0}; PM Cc rules: ${oldRouting.length}.`,
  );
  console.log(`People matched by email: ${personMap.size} of ${oldProfiles.length}.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

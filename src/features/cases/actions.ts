"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireRole, requireUser } from "@/lib/supabase/dal";
import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { toRuleError } from "@/lib/rule-error";
import type { Enums } from "@/lib/supabase/database.types";
import { COLUMNS_COOKIE, STANDARD_COLUMNS, columnsToKeep } from "./columns";
import {
  listCases,
  listCasesForExport,
  listMonthProgress,
  type CaseListRow,
  type MonthProgress,
} from "./queries";
import { listMonthTargetsOfCases } from "@/features/targets/queries";
import { myPmScope } from "@/features/teams/queries";
import { canAssign, isProjectManager } from "./permissions";
import { currentMonthInCairo } from "@/features/targets/schema";
import {
  addCaseNoteSchema,
  LIST_MOST,
  EXPORT_PART,
  exportPartSchema,
  moreCasesSchema,
  adminUpdateFieldSchema,
  assignCaseSchema,
  bulkSaveSchema,
  durationListSchema,
  createCaseSchema,
  legacyRuleSchema,
  pmUpdateCaseSchema,
  recordPocSchema,
  removeCaseLinkSchema,
  saveColumnsSchema,
  setCaseLinkSchema,
  setLegacySchema,
  unassignCaseSchema,
} from "./schema";

// Every write goes through a database function that re-checks who is calling
// and applies the rule (0007_register_rules.sql). The actions validate the
// shape, call the function, and turn its refusal into a Result.

function revalidateCase(caseId: string) {
  revalidatePath("/cases");
  revalidatePath("/cases");
  revalidatePath(`/cases/${caseId}`);
}

/** How long a second try still counts as the same save. */
const SAME_SAVE_MS = 5 * 60 * 1000;

export async function recordPoc(
  input: unknown,
): Promise<Result<{ increment: number; alreadySaved?: boolean; needsApproval?: boolean }>> {
  try {
    const user = await requireUser();
    const parsed = recordPocSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { caseId, fromList, again } = parsed.data;
    const poc = Math.round(parsed.data.percent * 100) / 10000;
    const supabase = await createClient();
    // From the list nothing is marked here: marking any screen makes the tool
    // draw the list again in the same answer, for every figure typed (that
    // cost several times the save itself). The list asks for one refresh once
    // the person pauses: `refreshAfterListSaves` (plan 056, DECISIONS 0069).
    const seen = () => {
      if (!fromList) revalidateCase(caseId);
    };
    if (again) {
      // The first try may have been saved although its answer never arrived
      // (the hosting plan refused it on the way back): do not record it twice.
      const { data: last } = await supabase
        .from("poc_updates")
        .select("poc, entered_by, entered_at")
        .eq("case_id", caseId)
        .order("entered_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (
        last &&
        Number(last.poc) === poc &&
        last.entered_by === user.id &&
        Date.now() - Date.parse(last.entered_at) < SAME_SAVE_MS
      ) {
        seen();
        return toResult({ increment: 0, alreadySaved: true });
      }
    }
    const { data, error } = await supabase.rpc("record_poc", {
      p_case_id: caseId,
      p_poc: poc,
      p_reason: parsed.data.reason || undefined,
    });
    // Below what the case started the month with: nothing is saved, and the
    // box offers to send the figure to the admin (plan 068 step 2).
    if (error?.details === "below_month_start") {
      return toResult({ increment: 0, needsApproval: true });
    }
    if (error) throw toRuleError(error);
    seen();
    return toResult({ increment: Number(data ?? 0) });
  } catch (err) {
    return fromError(err);
  }
}

/** A dated note on top of the case's notes, from the cases list (0052). */
export async function addCaseNote(input: unknown): Promise<Result<{ notes: string }>> {
  try {
    await requireUser();
    const parsed = addCaseNoteSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("add_case_note", {
      p_case_id: parsed.data.caseId,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult({ notes: String(data ?? "") });
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Every case the list's filters give, for the Export button: a read asked for
 * by a click, so it is an action (no API route). RLS decides what the caller
 * gets, as on the list itself; nothing is changed.
 */
export async function exportCases(
  input: unknown,
): Promise<Result<{ rows: CaseListRow[]; total: number | null; size: number }>> {
  try {
    await requireUser();
    const parsed = exportPartSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { offset, ...filters } = parsed.data;
    const { rows, total } = await listCasesForExport(filters, offset);
    return toResult({ rows, total, size: EXPORT_PART });
  } catch (err) {
    return fromError(err);
  }
}

export type MoreCases = {
  rows: CaseListRow[];
  /** A project manager's month figures of these rows, by case. */
  progress: Record<string, MonthProgress>;
  targets: Record<string, { final_pct: number | null; final_egp: number | null }>;
};

/**
 * The next rows of the cases list, after the ones already on screen (plan
 * 048). A read, like the export: the list asks for it as the person scrolls,
 * so only the new rows are read instead of the whole list again. RLS decides
 * what the caller gets, as on the list itself; nothing is changed.
 */
export async function moreCases(input: unknown): Promise<Result<MoreCases>> {
  try {
    const user = await requireUser();
    const parsed = moreCasesSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { offset, size, ...filters } = parsed.data;
    const room = Math.max(0, Math.min(size, LIST_MOST - offset));
    if (room === 0) return toResult({ rows: [], progress: {}, targets: {} });
    const { rows } = await listCases(filters, room, { offset, count: false });
    const ids = rows.map((c) => c.id!);
    const isPm = user.role === "project_manager";
    const [progress, targets] = await Promise.all([
      isPm ? listMonthProgress(ids) : new Map<string, MonthProgress>(),
      isPm ? listMonthTargetsOfCases(currentMonthInCairo(), ids) : new Map<string, never>(),
    ]);
    return toResult({
      rows,
      progress: Object.fromEntries(progress),
      targets: Object.fromEntries(targets),
    });
  } catch (err) {
    return fromError(err);
  }
}

export async function pmUpdateCase(input: unknown): Promise<Result<null>> {
  try {
    await requireUser();
    const parsed = pmUpdateCaseSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("pm_update_case", {
      p_case_id: parsed.data.caseId,
      p_status: parsed.data.status as Enums<"case_status">,
      p_notes: parsed.data.notes ?? "",
      p_hold_reason: parsed.data.holdReason ?? "",
      p_action_required: parsed.data.actionRequired ?? "",
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

export async function adminUpdateCaseField(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = adminUpdateFieldSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_update_case_field", {
      p_case_id: parsed.data.caseId,
      p_field: parsed.data.field,
      p_value: parsed.data.value,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Tag a case as legacy (admin-only from then on), or remove the tag. */
export async function setCaseLegacy(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = setLegacySchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_case_legacy", {
      p_case_id: parsed.data.caseId,
      p_legacy: parsed.data.legacy,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Move the two dates of the legacy rule and re-tag the cases (the ones tagged
 * by hand keep what was chosen). Admin only; the function re-checks.
 */
export async function applyLegacyRule(
  input: unknown,
): Promise<Result<{ tagged: number; untagged: number; legacy: number }>> {
  try {
    await requireRole("admin");
    const parsed = legacyRuleSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("apply_legacy_rule", {
      p_finished_before: parsed.data.finishedBefore,
      p_paid_before: parsed.data.paidBefore,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    const out = (data ?? {}) as { tagged?: number; untagged?: number; legacy?: number };
    revalidatePath("/cases", "layout");
    revalidatePath("/cases");
    return toResult({
      tagged: Number(out.tagged ?? 0),
      untagged: Number(out.untagged ?? 0),
      legacy: Number(out.legacy ?? 0),
    });
  } catch (err) {
    return fromError(err);
  }
}

/** The admin, or a PM who leads a team (plan 049). */
async function requireAssigner() {
  const user = await requireUser();
  const leads = isProjectManager(user) && (await myPmScope()).leads;
  if (!canAssign(user, leads)) throw new ForbiddenError();
  return user;
}

export async function assignCase(input: unknown): Promise<Result<null>> {
  try {
    // the admin, or a team leader inside their team: `assign_case` decides which cases (0054)
    await requireAssigner();
    const parsed = assignCaseSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("assign_case", {
      p_case_id: parsed.data.caseId,
      p_pm_id: parsed.data.pmId,
      p_shared: parsed.data.shared,
      p_note: parsed.data.note ?? "",
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Assign several queue cases to one PM. Reports how many went through. */
/** Takes a case away from whoever holds it; they stay on its history. */
export async function unassignCase(input: unknown): Promise<Result<null>> {
  try {
    await requireAssigner();
    const parsed = unassignCaseSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("unassign_case", {
      p_case_id: parsed.data.caseId,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * A person's own columns for All cases and My cases. A preference, not data: it is kept in
 * a cookie in their browser, and the standard view clears it.
 */
export async function saveCaseColumns(input: unknown): Promise<Result<null>> {
  try {
    await requireUser(); // admins and viewers on All cases, PMs on My cases
    const parsed = saveColumnsSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    // the progress box in the last place is where it stands anyway (plan 070)
    const keep = columnsToKeep(parsed.data.columns);
    if (keep.length === 0) throw new ValidationError([], "Keep at least one column.");
    const value = keep.join(".");
    const store = await cookies();
    if (value === STANDARD_COLUMNS.join(".")) store.delete(COLUMNS_COOKIE);
    else {
      store.set(COLUMNS_COOKIE, value, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
        httpOnly: true,
      });
    }
    revalidatePath("/cases");
    revalidatePath("/cases");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** An admin adds a case that did not come from an iGouna report. */
export async function createCase(input: unknown): Promise<Result<{ id: string }>> {
  try {
    await requireRole("admin");
    const parsed = createCaseSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const v = parsed.data;
    const text = (value: string | number | undefined) =>
      value === undefined || value === "" ? "" : String(value);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_create_case", {
      p: {
        finance_system: v.financeSystem,
        invoice_id: text(v.invoiceId),
        quotation_id: text(v.quotationId),
        unit_code: v.unitCode,
        category: v.category,
        fee_type: v.category === "fees" ? text(v.feeType) : "",
        stream: text(v.stream),
        scope_of_work: text(v.scopeOfWork),
        zone: text(v.zone),
        client_name: text(v.clientName),
        client_email: text(v.clientEmail),
        invoice_date: text(v.invoiceDate),
        invoice_paid_on: text(v.invoicePaidOn),
        amount_before_vat_egp: String(v.amountBeforeVat),
        total_incl_vat_egp: text(v.totalInclVat),
        contractual_duration_days: text(v.contractualDurationDays),
        duration_days: text(v.durationDays),
        notes: text(v.notes),
      },
      p_note: v.note,
    });
    if (error) throw toRuleError(error);
    const id = String(data);
    revalidateCase(id);
    revalidatePath("/dashboard");
    return toResult({ id });
  } catch (err) {
    return fromError(err);
  }
}

/**
 * The bulk-edit grid: field changes, assignments and new cases in one save
 * with one note. The database applies all of it or none (0026 admin_bulk_save).
 */
export async function bulkSaveCases(
  input: unknown,
): Promise<Result<{ changed: number; assigned: number; added: number }>> {
  try {
    await requireRole("admin");
    const parsed = bulkSaveSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const v = parsed.data;
    const text = (value: string | number | undefined) =>
      value === undefined || value === "" ? "" : String(value);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_bulk_save", {
      p: {
        changes: v.changes.map((c) => ({ case_id: c.caseId, field: c.field, value: c.value })),
        assignments: v.assignments.map((a) => ({ case_id: a.caseId, pm_id: a.pmId })),
        new_cases: v.newCases.map((n) => ({
          finance_system: n.financeSystem,
          unit_code: n.unitCode,
          category: "works",
          stream: n.stream,
          quotation_id: text(n.quotationId),
          invoice_paid_on: text(n.invoicePaidOn),
          amount_before_vat_egp: String(n.amountBeforeVat),
          scope_of_work: text(n.scopeOfWork),
          contractual_duration_days: text(n.contractualDurationDays),
          duration_days: text(n.durationDays),
          pm_id: text(n.pmId),
        })),
      },
      p_note: v.note,
    });
    if (error) throw toRuleError(error);
    revalidatePath("/cases", "layout");
    revalidatePath("/cases");
    revalidatePath("/dashboard");
    const out = data as { changed: number; assigned: number; added: number };
    return toResult(out);
  } catch (err) {
    return fromError(err);
  }
}

export type DurationListRow = {
  caseId: string;
  quotationId: number;
  caseRef: string | null;
  unit: string | null;
  financeSystem: string;
  status: string;
  /** The contractual days stored now, and the ones asked for. */
  was: number | null;
  days: number;
};

/**
 * Contractual durations for a list of quotations (plan 049 step 3): iGouna's
 * report carries none, so the admin pastes quotation numbers with their days.
 * `apply: false` only looks the cases up and changes nothing (the preview);
 * `apply: true` saves through the bulk save, so every change is under the one
 * note, in the case's history, and can be reverted from the Activity log.
 */
export async function setDurationsByQuotation(
  input: unknown,
): Promise<Result<{ rows: DurationListRow[]; notFound: number[]; changed: number }>> {
  try {
    await requireRole("admin");
    const parsed = durationListSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const { lines, note, apply } = parsed.data;
    if (apply && note.length < 3) {
      throw new ValidationError([], "A note is required for these changes.");
    }
    const daysOf = new Map(lines.map((line) => [line.quotationId, line.days]));
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("cases")
      .select(
        "id, case_ref, unit_code, quotation_id, finance_system, status, contractual_duration_days",
      )
      .in("quotation_id", [...daysOf.keys()])
      .eq("category", "works")
      .neq("record_class", "historic")
      .order("quotation_id", { ascending: true })
      .limit(1000);
    if (error) throw error;
    const rows: DurationListRow[] = (data ?? []).map((c) => ({
      caseId: c.id,
      quotationId: Number(c.quotation_id),
      caseRef: c.case_ref,
      unit: c.unit_code,
      financeSystem: c.finance_system,
      status: c.status,
      was: c.contractual_duration_days,
      days: daysOf.get(Number(c.quotation_id))!,
    }));
    const found = new Set(rows.map((row) => row.quotationId));
    const notFound = [...daysOf.keys()].filter((quotation) => !found.has(quotation));
    const changes = rows.filter((row) => row.was !== row.days);
    if (!apply || changes.length === 0) return toResult({ rows, notFound, changed: 0 });

    const { error: saveError } = await supabase.rpc("admin_bulk_save", {
      p: {
        changes: changes.map((row) => ({
          case_id: row.caseId,
          field: "contractual_duration_days",
          value: String(row.days),
        })),
        assignments: [],
        new_cases: [],
      },
      p_note: note,
    });
    if (saveError) throw toRuleError(saveError);
    revalidatePath("/cases", "layout");
    revalidatePath("/cases");
    revalidatePath("/dashboard");
    return toResult({ rows, notFound, changed: changes.length });
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Sequence of works: make this case's dates follow another case of the same
 * unit (plan 032). Admin only; the function re-checks and keeps the history.
 */
export async function setCaseLink(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = setCaseLinkSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("set_case_link", {
      p_case_id: parsed.data.caseId,
      p_predecessor_id: parsed.data.predecessorId,
      p_relation: parsed.data.relation,
      p_lag_days: parsed.data.lagDays,
      p_note: parsed.data.note,
    });
    if (error) throw toRuleError(error);
    revalidateCase(parsed.data.caseId);
    revalidatePath("/cases/[id]", "page");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/** Remove the sequence of works: the case's dates go back to its own rules. */
export async function removeCaseLink(input: unknown): Promise<Result<null>> {
  try {
    await requireRole("admin");
    const parsed = removeCaseLinkSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("case_links")
      .delete()
      .eq("case_id", parsed.data.caseId)
      .select("case_id");
    if (error) throw toRuleError(error);
    if (!data || data.length === 0) {
      throw new ValidationError([], "This case does not follow another one.");
    }
    revalidateCase(parsed.data.caseId);
    revalidatePath("/cases/[id]", "page");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

/**
 * Asked by the cases list a few seconds after the last progress figure saved
 * in it: the screen is drawn again once, and the browser forgets the screens
 * it kept, so the saved figures show everywhere (plan 056).
 */
export async function refreshAfterListSaves(): Promise<Result<null>> {
  try {
    await requireUser();
    // every screen, not "/cases" alone: the person may already have clicked
    // through to a case, and that page must be drawn again too
    revalidatePath("/", "layout");
    return toResult(null);
  } catch (err) {
    return fromError(err);
  }
}

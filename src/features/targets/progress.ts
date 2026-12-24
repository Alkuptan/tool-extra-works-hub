// The figures the Targets and Contractor targets pages show per row and in
// their totals. Pure, so the sums are unit-tested.

/** One target row reduced to the numbers that are compared. All POC values are 0–1. */
export type ProgressFigures = {
  /** Progress the month started with (what the target was worked out from). */
  start: number;
  /** Progress the target asks for by the end of the month. */
  target: number;
  /** Progress now. */
  now: number;
  /** now − target: negative while short of the target. */
  diff: number;
  /** EGP the target is worth. */
  targetEgp: number;
  /** EGP gained since the start of the month. */
  achievedEgp: number;
  /** achievedEgp − targetEgp. */
  diffEgp: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const num = (value: number | string | null | undefined) => Number(value ?? 0) || 0;

/**
 * A PM target: `add` is the progress to ADD this month (case_targets.final_pct),
 * on top of what the case started with.
 */
export function pmTargetFigures(row: {
  current_poc: number | string | null;
  final_pct: number | string | null;
  poc_now: number | string | null;
  amount_before_vat_egp: number | string | null;
}): ProgressFigures {
  const start = clamp01(num(row.current_poc));
  const target = clamp01(start + num(row.final_pct));
  const now = clamp01(row.poc_now === null ? start : num(row.poc_now));
  const amount = num(row.amount_before_vat_egp);
  const targetEgp = (target - start) * amount;
  const achievedEgp = Math.max(0, now - start) * amount;
  return {
    start,
    target,
    now,
    diff: now - target,
    targetEgp,
    achievedEgp,
    diffEgp: achievedEgp - targetEgp,
  };
}

/**
 * A contractor target: `final_pct` is the progress to REACH (not to add), and
 * "now" is the contractor's own invoiced progress on the agreement.
 */
export function contractorTargetFigures(row: {
  current_poc: number | string | null;
  final_pct: number | string | null;
  progress_now: number | string | null;
  value_egp: number | string | null;
}): ProgressFigures {
  const start = clamp01(num(row.current_poc));
  const target = Math.max(start, clamp01(num(row.final_pct)));
  const now = clamp01(row.progress_now === null ? start : num(row.progress_now));
  const value = num(row.value_egp);
  const targetEgp = (target - start) * value;
  const achievedEgp = Math.max(0, now - start) * value;
  return {
    start,
    target,
    now,
    diff: now - target,
    targetEgp,
    achievedEgp,
    diffEgp: achievedEgp - targetEgp,
  };
}

export type ProgressTotals = {
  rows: number;
  /** Sum of the amounts the rows are weighted by. */
  value: number;
  /** Value-weighted progress, 0–1 (null when there is no value). */
  start: number | null;
  target: number | null;
  now: number | null;
  diff: number | null;
  targetEgp: number;
  achievedEgp: number;
  diffEgp: number;
};

/** Totals for the rows in view: EGP figures add up; progress is weighted by value. */
export function totalFigures(rows: { figures: ProgressFigures; value: number }[]): ProgressTotals {
  const value = rows.reduce((sum, r) => sum + r.value, 0);
  const weighted = (pick: (f: ProgressFigures) => number) =>
    value > 0 ? rows.reduce((sum, r) => sum + pick(r.figures) * r.value, 0) / value : null;
  const add = (pick: (f: ProgressFigures) => number) =>
    rows.reduce((sum, r) => sum + pick(r.figures), 0);
  const now = weighted((f) => f.now);
  const target = weighted((f) => f.target);
  return {
    rows: rows.length,
    value,
    start: weighted((f) => f.start),
    target,
    now,
    diff: now === null || target === null ? null : now - target,
    targetEgp: add((f) => f.targetEgp),
    achievedEgp: add((f) => f.achievedEgp),
    diffEgp: add((f) => f.diffEgp),
  };
}

/** Whether a targets line belongs to somebody: a case with no PM counts toward no PM's figures. */
export function hasPm(row: { pm_names: string | null | undefined }): boolean {
  return splitNames(row.pm_names).length > 0;
}

/** The separate names in a list of PMs: "A, B" or "A / B" (a shared case). */
export function splitNames(names: string | null | undefined): string[] {
  return (names ?? "")
    .split(/,|\s\/\s/)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** The contractors' side of one case this month: their agreements rolled into one line. */
export type ContractorSide = {
  /** Value-weighted progress the agreements started the month with, 0–1. */
  start: number;
  /** Value-weighted progress their targets ask for. */
  target: number;
  /** Value-weighted progress invoiced now. */
  now: number;
  agreements: number;
  /** One line per agreement, for the cell's hover text. */
  detail: string;
};

/**
 * Contractor targets grouped by case. A case can have several agreements
 * (even several contractors); their progress is weighted by agreement value.
 */
export function contractorSideByCase(
  rows: {
    case_id: string | null;
    contractor: string | null;
    agreement_ref: string | null;
    current_poc: number | string | null;
    final_pct: number | string | null;
    progress_now: number | string | null;
    value_egp: number | string | null;
  }[],
): Map<string, ContractorSide> {
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!row.case_id) continue;
    grouped.set(row.case_id, [...(grouped.get(row.case_id) ?? []), row]);
  }
  const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;
  const out = new Map<string, ContractorSide>();
  for (const [caseId, list] of grouped) {
    const figures = list.map((row) => ({
      figures: contractorTargetFigures(row),
      value: num(row.value_egp),
      row,
    }));
    const totals = totalFigures(figures);
    // agreements with no value still count, evenly
    const even = (pick: (f: ProgressFigures) => number) =>
      figures.reduce((sum, f) => sum + pick(f.figures), 0) / figures.length;
    out.set(caseId, {
      start: totals.start ?? even((f) => f.start),
      target: totals.target ?? even((f) => f.target),
      now: totals.now ?? even((f) => f.now),
      agreements: list.length,
      detail: figures
        .map(
          (f) =>
            `${f.row.contractor ?? "Contractor"}${f.row.agreement_ref ? ` (${f.row.agreement_ref})` : ""}: target ${pct(f.figures.target)}, invoiced ${pct(f.figures.now)}`,
        )
        .join("\n"),
    });
  }
  return out;
}

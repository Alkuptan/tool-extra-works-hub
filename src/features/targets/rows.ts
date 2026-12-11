// One line of the Targets list, as plain values: the page works every line
// out and hands them to the browser, which draws the first ones and adds the
// rest on scroll (plan 055). The same lines feed the Excel download, so a
// line carries the download's fields too. Pure, so it is unit-tested.
import { formatPercent } from "@/lib/format";
import type { TargetExportRow } from "./export";
import type { ContractorSide, ProgressFigures } from "./progress";

export type TargetRow = TargetExportRow & {
  id: string;
  /** The deadline fell before the month began. */
  late: boolean;
  /** Progress to add this month as stored (0–1). */
  finalPct: number | null;
  /** The small line under "To add": how the figure came about. */
  how: string;
  /** Its hover text. */
  howTitle: string;
  /** Agreements behind the contractor figures; 0 = no contractor target. */
  sideAgreements: number;
  sideDetail: string;
  /** Finance's actual for the case, when the month has actuals. */
  actual: number | null;
  /** Progress on a case with no target this month: nothing to change. */
  extra: boolean;
  held: boolean;
  /** The admin's override in points, or null. */
  override: number | null;
};

type Source = {
  case_id: string | null;
  pm_names: string | null;
  unit_code: string | null;
  scope: string | null;
  contractor: string | null;
  deadline_date: string | null;
  final_pct: number | string | null;
  deadline_pct: number | string | null;
  raised_pct: number | string | null;
  override_pct: number | string | null;
  override_note: string | null;
  target_hold: boolean | null;
  target_hold_note: string | null;
};

const pct = (value: number | string | null) =>
  formatPercent(value === null ? null : Number(value), 1);

export function targetRow(
  t: Source,
  given: {
    month: string;
    caseRef: string;
    streamLabel: string;
    figures: ProgressFigures;
    value: number;
    side: ContractorSide | undefined;
    extra: boolean;
    actual: number | null;
  },
): TargetRow {
  const { figures, side, extra } = given;
  const overridden = t.override_pct !== null;
  const raised = Number(t.raised_pct);
  return {
    id: t.case_id ?? "",
    pm: t.pm_names ?? "Unassigned",
    unit: t.unit_code ?? "",
    caseRef: given.caseRef,
    scope: t.scope ?? "",
    stream: given.streamLabel,
    contractor: t.contractor ?? "",
    deadline: t.deadline_date ?? "",
    invoiceEgp: given.value,
    start: figures.start,
    toAdd: figures.target - figures.start,
    target: figures.target,
    now: figures.now,
    targetEgp: figures.targetEgp,
    achievedEgp: figures.achievedEgp,
    contractorTarget: side ? side.target : null,
    contractorNow: side ? side.now : null,
    late: Boolean(t.deadline_date && t.deadline_date < given.month),
    finalPct: t.final_pct === null ? null : Number(t.final_pct),
    how: extra
      ? "no target"
      : t.target_hold
        ? "target held"
        : overridden
          ? "overridden"
          : !t.pm_names
            ? "no PM: no target"
            : raised < 0
              ? `${pct(t.deadline_pct)} from the dates, brought down`
              : raised > 0
                ? `${pct(t.deadline_pct)} + ${pct(t.raised_pct)}`
                : "deadline",
    howTitle: extra
      ? "This case had no target this month; what it gained still counts"
      : t.target_hold
        ? (t.target_hold_note ?? "")
        : overridden
          ? (t.override_note ?? "")
          : "Deadline part, and the part raised to meet the requirement",
    sideAgreements: side ? side.agreements : 0,
    sideDetail: side ? side.detail : "",
    actual: given.actual,
    extra,
    held: Boolean(t.target_hold),
    override: overridden ? Math.round(Number(t.override_pct) * 10000) / 100 : null,
  };
}

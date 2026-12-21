import Link from "@/components/link";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { columnByKey, splitForWork, type CaseColumnKey } from "../columns";
import { OPEN_STATUSES, isPmLocked } from "../labels";
import type { CaseListRow, MonthProgress } from "../queries";
import { caseCell } from "./case-cell";
import { LegacyTag } from "./legacy";
import { NoteAdd } from "./note-add";
import { PmAssign } from "./pm-assign";
import { PocInput } from "./poc-input";
import { ProgressFigure } from "./list-refresh";
import { DaysInput } from "./days-input";
import { unassignedLabel, zoneTeamName, type ZoneTeams } from "@/features/teams/zones";

/** What every row of the list is drawn with: who is looking and which columns. */
export type CaseRowView = {
  columnKeys: CaseColumnKey[];
  admin: boolean;
  isPm: boolean;
  /** Saturday that starts the current week: older progress shows as stale. */
  weekStart: string;
  /** The admin, or a team leader: the PM column is something to click. */
  assigns: boolean;
  /** The PMs they may give a case to: all for the admin, the team for a leader. */
  assignable: { id: string; name: string }[];
  /** Team by zone: a case with no PM says whose it is to give out (0054). */
  zoneTeams: ZoneTeams;
};

export type CaseRowTarget = { final_pct: number | null; final_egp: number | null };

/**
 * One row of the cases list. The page draws the first rows with it and the
 * rows added as the person scrolls are drawn with it in the browser, so both
 * look and work the same (plan 048). The role flags come from the server.
 */
export function CaseRow({
  c,
  view,
  target,
  gained,
}: {
  c: CaseListRow;
  view: CaseRowView;
  target?: CaseRowTarget;
  gained?: MonthProgress;
}) {
  const { admin, isPm } = view;
  const label = c.unit_code ?? c.case_ref ?? "this case";
  // a running case nobody holds belongs to its zone's team
  const waiting = !c.pm_names && OPEN_STATUSES.includes(c.status!);
  const nobody = unassignedLabel(waiting ? zoneTeamName(view.zoneTeams, c.zone, c.sector) : null);
  // the box: an open case for the admin, an open case that is not legacy for a PM
  const typed =
    OPEN_STATUSES.includes(c.status!) && (isPm ? !c.is_legacy : c.record_class !== "historic");
  const { before, after } = isPm
    ? splitForWork(view.columnKeys)
    : { before: view.columnKeys, after: [] };
  const cell = (key: CaseColumnKey, index: number) => {
    if (key === "entry") {
      return (
        <TableCell key={key} data-label="New progress" data-wide>
          {typed ? <PocInput caseId={c.id!} current={c.poc_current} inList /> : null}
        </TableCell>
      );
    }
    const column = columnByKey(key);
    const { text, title } = caseCell(key, c);
    return (
      <TableCell
        key={key}
        title={title}
        // on a phone the row is a card and each figure carries its heading (plan 081 step 2)
        data-label={column.label}
        data-wide={key === "note" ? "" : undefined}
        className={cn(
          "truncate",
          column.right && "text-right tabular-nums",
          index === 0 && "sticky left-0 z-10 bg-background",
        )}
      >
        {index === 0 ? (
          <>
            <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
              {text}
            </Link>
            {c.is_legacy ? <LegacyTag className="ml-1.5" /> : null}
          </>
        ) : key === "pm" && view.assigns ? (
          <PmAssign
            caseId={c.id!}
            label={label}
            pmNames={c.pm_names}
            nobody={nobody}
            pms={view.assignable}
            locked={isPmLocked(c.status!, c.poc_current)}
          />
        ) : key === "contractual_days" && admin && c.record_class !== "historic" ? (
          // the admin types the contractual duration in the row; a PM and a viewer read it
          <DaysInput caseId={c.id!} label={label} days={c.contractual_duration_days} />
        ) : key === "note" ? (
          <NoteAdd
            caseId={c.id!}
            label={label}
            notes={c.notes}
            // the admin, or a PM on the cases they see (their own)
            canAdd={(admin || isPm) && c.record_class !== "historic" && (admin || !c.is_legacy)}
          />
        ) : key === "pm" && waiting ? (
          <span className="text-muted-foreground">{nobody}</span>
        ) : key === "progress" ? (
          // follows a figure saved in this row at once (plan 056)
          <ProgressFigure caseId={c.id!} current={c.poc_current} />
        ) : (
          text
        )}
      </TableCell>
    );
  };
  return (
    <TableRow>
      {before.map(cell)}
      {isPm ? <WorkCells c={c} weekStart={view.weekStart} target={target} gained={gained} /> : null}
      {after.map((key) => cell(key, before.length))}
    </TableRow>
  );
}

/** A project manager's three figures: last progress, the month's target and what is achieved. */
function WorkCells({
  c,
  weekStart,
  target,
  gained,
}: {
  c: CaseListRow;
  weekStart: string;
  target?: CaseRowTarget;
  gained?: MonthProgress;
}) {
  const stale = !c.poc_week_start || c.poc_week_start < weekStart;
  const met = target && gained && gained.achievedPct >= Number(target.final_pct ?? 0);
  // Progress is typed on open cases only; a finished or legacy one is read.
  const open = OPEN_STATUSES.includes(c.status!) && !c.is_legacy;
  return (
    <>
      <TableCell className="text-right tabular-nums" data-label="Last progress">
        <ProgressFigure caseId={c.id!} current={c.poc_current} />
        <div
          className={stale && open ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
        >
          {c.poc_week_start ? `week of ${formatDate(c.poc_week_start)}` : "never"}
        </div>
      </TableCell>
      <TableCell className="text-right tabular-nums" data-label="Target this month">
        {target ? (
          <>
            +{formatPercent(target.final_pct, 1)}
            <div className="text-xs text-muted-foreground">EGP {formatEgp(target.final_egp)}</div>
          </>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums" data-label="Achieved this month">
        {!gained || (gained.achievedPct === 0 && !target) ? (
          "—"
        ) : (
          <>
            <span className={target ? (met ? "text-emerald-700" : "text-destructive") : undefined}>
              +{formatPercent(gained.achievedPct, 1)}
            </span>
            <div className="text-xs text-muted-foreground">EGP {formatEgp(gained.achievedEgp)}</div>
          </>
        )}
      </TableCell>
    </>
  );
}

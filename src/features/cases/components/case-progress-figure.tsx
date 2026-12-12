"use client";

import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useProgressFigure } from "./list-refresh";

/**
 * The Progress box at the top of a case page. It shows the figure this
 * browser has just saved for the case the moment the save is answered, as a
 * row of the cases list does, without waiting for the page to be drawn again
 * (plan 060 step 3); when the page brings its own newer figure, that shows.
 */
export function CaseProgressFigure({
  caseId,
  current,
  previous,
  target,
}: {
  caseId: string;
  current: number | null;
  previous: number | null;
  /** where the schedule says the case should be today, when it has one */
  target: number | null;
}) {
  const shown = useProgressFigure(caseId, current);
  // just saved here and the page not drawn again yet: what it showed is now the previous one
  const before = shown !== current ? current : previous;
  const reached = target !== null && (shown ?? 0) >= target;
  return (
    <>
      <span className="tabular-nums">{formatPercent(shown, 1)}</span>
      {target !== null ? (
        <span
          className={cn(
            "ml-2 text-xs font-medium tabular-nums",
            reached ? "text-green-600" : "text-red-600",
          )}
          title={
            reached
              ? "At or above where the schedule says it should be today"
              : "Below where the schedule says it should be today"
          }
        >
          target {formatPercent(target)}
        </span>
      ) : null}
      <span className="block text-xs font-normal text-muted-foreground">
        previous {formatPercent(before, 1)}
      </span>
    </>
  );
}

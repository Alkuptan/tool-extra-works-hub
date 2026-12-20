"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recordPoc } from "../actions";
import { noteSavedFigure, refreshListSoon, useProgressFigure } from "./list-refresh";

/** Waits before a save is tried again when its answer did not arrive. */
const TRY_AGAIN_MS = [3000, 8000, 15000];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One box: the current cumulative progress, as a percent. The tool works out
 * the increment. A lower figure asks for the reason; the database decides how
 * far down it may go (a project manager: to what the case started the month
 * with, an admin: anywhere).
 *
 * A save whose answer does not arrive (the tool is busy) is tried again by
 * itself, three times, with the figure kept in the box.
 */
export function PocInput({
  caseId,
  current,
  inList,
}: {
  caseId: string;
  /** stored 0–1 fraction, or null when nothing was recorded yet */
  current: number | null;
  /** A row of the cases list: the list is drawn again after a pause, not per save. */
  inList?: boolean;
}) {
  // what the screen has, or what this tab saved since (the screen catches up later)
  const shown = useProgressFigure(caseId, current);
  const currentPercent = shown === null ? null : Math.round(shown * 10000) / 100;
  const [value, setValue] = useState(currentPercent === null ? "" : String(currentPercent));
  // A newer figure arrived (a save elsewhere, a refresh): the box follows it,
  // unless something else is being typed in it.
  const [basis, setBasis] = useState(currentPercent);
  if (basis !== currentPercent) {
    setBasis(currentPercent);
    if (value === (basis === null ? "" : String(basis))) {
      setValue(currentPercent === null ? "" : String(currentPercent));
    }
  }
  const [reason, setReason] = useState("");
  const [again, setAgain] = useState(false);
  // a try of this figure got no answer: it may have been saved all the same,
  // so the next try (by itself or by a press on Save) says it is a second one
  const unanswered = useRef<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const typed = value.trim() === "" ? null : Number(value);
  const isLower = typed !== null && currentPercent !== null && typed < currentPercent;
  const unchanged = typed === null || typed === currentPercent;

  function save() {
    if (typed === null || Number.isNaN(typed)) {
      toast.error("Enter the current progress as a percent.");
      return;
    }
    if (isLower && reason.trim().length < 3) {
      toast.error("Give the reason for lowering the progress.");
      return;
    }
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof recordPoc>> | null = null;
      for (let attempt = 0; result === null; attempt++) {
        try {
          result = await recordPoc({
            caseId,
            percent: typed,
            reason,
            fromList: inList,
            again: unanswered.current === typed,
          });
        } catch {
          unanswered.current = typed;
          // no answer: the tool is busy. The figure stays in the box.
          const pause = TRY_AGAIN_MS[attempt];
          if (pause === undefined) break;
          setAgain(true);
          await wait(pause);
        }
      }
      setAgain(false);
      if (result === null) {
        toast.error(
          `${typed}% is not saved yet: the tool is busy. It is still in the box: press Save again in a moment.`,
        );
        return;
      }
      unanswered.current = null;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setReason("");
      noteSavedFigure(caseId, Math.round(typed * 100) / 10000, current);
      const points = Math.round(result.data.increment * 10000) / 100;
      toast.success(
        result.data.alreadySaved
          ? `Saved ${typed}%.`
          : `Saved ${typed}% (${points >= 0 ? "+" : ""}${points} points).`,
      );
      if (inList) refreshListSoon();
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="any"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label="Current cumulative progress, percent"
          className="h-9 w-20 text-right"
          disabled={isPending}
        />
        <span className="text-sm text-muted-foreground">%</span>
        <Button size="sm" onClick={save} disabled={isPending || unchanged}>
          {again ? "Trying again…" : isPending ? "Saving…" : "Save"}
        </Button>
      </div>
      {isLower ? (
        <Input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason for lowering (required)"
          aria-label="Reason for lowering the progress"
          className="h-9"
          disabled={isPending}
        />
      ) : null}
    </div>
  );
}

"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recordPoc } from "../actions";
import { requestLowerPoc } from "@/features/requests/actions";
import { noteSavedFigure, refreshListSoon, useProgressFigure } from "./list-refresh";

/** Waits before a save is tried again when its answer did not arrive. */
const TRY_AGAIN_MS = [3000, 8000, 15000];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One box: the current cumulative progress, as a percent. The tool works out
 * the increment. A lower figure asks for the reason; the database decides how
 * far down it may go (a project manager: to what the case started the month
 * with, an admin: anywhere). A figure below that start is not saved: the box
 * offers to send it to the admin, who approves it on Requests (plan 068).
 *
 * Besides the Save button, the Enter key saves, and so does leaving the box
 * (a click or Tab elsewhere) with a changed figure; leaving it stays quiet
 * when the figure cannot be saved as it is (plan 072).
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
  // the figure the database refused as below the month's start: it can be sent to the admin
  const [toAsk, setToAsk] = useState<number | null>(null);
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
      if (result.data.needsApproval) {
        setToAsk(typed);
        return;
      }
      setToAsk(null);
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

  // Enter in the figure or the reason: the same as a press on Save
  function onEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!isPending && !unchanged) save();
  }

  // Leaving the box for somewhere else saves a changed figure. It says nothing
  // when the figure is not ready (no number, a lower one with no reason yet,
  // one already refused as below the month's start): the box keeps it.
  function onLeave(event: React.FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (isPending || unchanged || typed === null || Number.isNaN(typed)) return;
    if (typed < 0 || typed > 100) return;
    if (isLower && reason.trim().length < 3) return;
    if (toAsk === typed) return;
    save();
  }

  function ask() {
    if (toAsk === null) return;
    startTransition(async () => {
      const result = await requestLowerPoc({ caseId, percent: toAsk, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${toAsk}% sent to the admin for approval.`);
      setToAsk(null);
      setReason("");
      setValue(currentPercent === null ? "" : String(currentPercent));
    });
  }

  return (
    <div className="flex flex-col gap-1.5" onBlur={onLeave}>
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="any"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onEnter}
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
          onKeyDown={onEnter}
          placeholder="Reason for lowering (required)"
          aria-label="Reason for lowering the progress"
          className="h-9"
          disabled={isPending}
        />
      ) : null}
      {toAsk !== null && typed === toAsk ? (
        <div className="flex flex-col gap-1.5 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          <span>
            {toAsk}% is below what this case started the month with: it needs the admin&apos;s
            approval.
          </span>
          <div>
            <Button size="sm" variant="outline" onClick={ask} disabled={isPending}>
              {isPending ? "Sending…" : "Send for approval"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

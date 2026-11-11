"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { recordPoc } from "../actions";

/**
 * One box: the current cumulative progress, as a percent. The tool works out
 * the increment. Lowering the figure is offered only to admins (canLower),
 * and then asks for the reason; the database enforces both.
 */
export function PocInput({
  caseId,
  current,
  canLower,
}: {
  caseId: string;
  /** stored 0–1 fraction, or null when nothing was recorded yet */
  current: number | null;
  canLower: boolean;
}) {
  const currentPercent = current === null ? null : Math.round(current * 10000) / 100;
  const [value, setValue] = useState(currentPercent === null ? "" : String(currentPercent));
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();

  const typed = value.trim() === "" ? null : Number(value);
  const isLower = typed !== null && currentPercent !== null && typed < currentPercent;
  const unchanged = typed === null || typed === currentPercent;

  function save() {
    if (typed === null || Number.isNaN(typed)) {
      toast.error("Enter the current progress as a percent.");
      return;
    }
    if (isLower && !canLower) {
      toast.error("Progress cannot go down. Ask an admin to correct it.");
      return;
    }
    startTransition(async () => {
      const result = await recordPoc({ caseId, percent: typed, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setReason("");
      const points = Math.round(result.data.increment * 10000) / 100;
      toast.success(`Saved ${typed}% (${points >= 0 ? "+" : ""}${points} points).`);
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
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
      {isLower && canLower ? (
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

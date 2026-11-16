"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { setUnitHold } from "../hold-actions";

/**
 * Hold, under the progress figure. The PM (or an admin) puts the unit's open
 * cases on hold with a reason, or resumes them. It is the same hold the case
 * page shows: status Hold, the reason, and the hold days.
 */
export function HoldBox({
  unitId,
  onHold,
  open,
  canEdit,
}: {
  unitId: string;
  /** How many of the unit's cases (that this person sees) are on hold now. */
  onHold: number;
  /** How many are not started or in progress, so could go on hold. */
  open: number;
  canEdit: boolean;
}) {
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const holding = onHold > 0;

  function run(hold: boolean) {
    startTransition(async () => {
      const result = await setUnitHold({ unitId, hold, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const n = result.data.cases;
      if (n === 0) {
        toast.info(
          hold
            ? "No case could go on hold. A case with a request waiting for the admin is decided first."
            : "No case was resumed.",
        );
        return;
      }
      toast.success(
        `${n} case${n === 1 ? "" : "s"} ${hold ? "put on hold" : "resumed"}. The case page shows it too.`,
      );
      setReason("");
    });
  }

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">Hold</h2>
      <p className="text-muted-foreground text-xs">
        {holding
          ? `${onHold} case${onHold === 1 ? " is" : "s are"} on hold${open > 0 ? `; ${open} still running` : ""}.`
          : open > 0
            ? `Not on hold. ${open} open case${open === 1 ? "" : "s"}.`
            : "No open case to hold."}
      </p>
      {canEdit && (holding || open > 0) ? (
        <>
          <Textarea
            aria-label="Reason"
            rows={2}
            placeholder={holding ? "Why it is resumed (or still held)" : "Reason for the hold"}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {open > 0 ? (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || reason.trim().length < 3}
                onClick={() => run(true)}
              >
                {holding ? "Hold the rest" : "Put on hold"}
              </Button>
            ) : null}
            {holding ? (
              <Button
                size="sm"
                disabled={pending || reason.trim().length < 3}
                onClick={() => run(false)}
              >
                Resume
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

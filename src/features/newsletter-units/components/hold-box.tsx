"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { setUnitHold } from "../hold-actions";

/**
 * Hold, under the progress figure. The PM (or an admin) marks the unit's
 * newsletter as on hold with a reason, or takes the mark off. It is a mark on
 * the newsletter only; the cases are not changed.
 */
export function HoldBox({
  unitId,
  reason: savedReason,
  since,
  casesOnHold = [],
  canEdit,
}: {
  unitId: string;
  /** The reason when the newsletter is on hold now; null when it is not. */
  reason: string | null;
  /** The day it was put on hold, as shown (e.g. "12 Nov 2026"). */
  since: string | null;
  /** Quotations of this unit whose case is on hold on its own page. */
  casesOnHold?: string[];
  canEdit: boolean;
}) {
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const holding = Boolean(savedReason);

  function run(hold: boolean) {
    startTransition(async () => {
      const result = await setUnitHold({ unitId, hold, reason: hold ? reason : "" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        hold
          ? "Newsletter on hold: its Status now reads ON HOLD. The cases are not changed."
          : "Hold taken off.",
      );
      setReason("");
    });
  }

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold">Newsletter hold</h2>
      {holding ? (
        <p className="text-xs">
          <span className="rounded bg-black px-1.5 py-0.5 font-medium text-white">On hold</span>
          {since ? <span className="text-muted-foreground"> since {since}</span> : null}
          <span className="mt-1 block break-words">{savedReason}</span>
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          Not on hold. A hold here changes this newsletter only: its Status reads ON HOLD on the
          page the client gets. The cases, their dates and targets stay as they are; to hold a case,
          use Requests on its page. The reason is for the team and is not printed.
        </p>
      )}
      {!holding && casesOnHold.length > 0 ? (
        <p className="rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          {casesOnHold.length === 1
            ? `Quotation ${casesOnHold[0]} is on hold on its case page`
            : `${casesOnHold.length} quotations are on hold on their case pages (${casesOnHold.join(", ")})`}
          , but this newsletter does not say so. Put the newsletter on hold here if the client
          should read ON HOLD.
        </p>
      ) : null}
      {canEdit ? (
        holding ? (
          <Button size="sm" disabled={pending} onClick={() => run(false)}>
            Take off hold
          </Button>
        ) : (
          <>
            <Textarea
              aria-label="Reason"
              rows={2}
              placeholder="Reason for the hold"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={pending || reason.trim().length < 3}
              onClick={() => run(true)}
            >
              Put the newsletter on hold
            </Button>
          </>
        )
      ) : null}
    </div>
  );
}

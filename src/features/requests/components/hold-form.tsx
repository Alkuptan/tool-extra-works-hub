"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminChange, setHold } from "../actions";

/**
 * The PM puts their own case on hold, or takes it off — at once, with a
 * reason, no approval (plan 038). When the hold ends, both finish dates move
 * forward by the days it lasted. The admin does the same on any case
 * (`asAdmin`: recorded as the admin's direct change).
 */
export function HoldForm({
  caseId,
  onHold,
  asAdmin = false,
  onDone,
}: {
  caseId: string;
  onHold: boolean;
  asAdmin?: boolean;
  /** Called after a successful change (the Status card closes its dialog). */
  onDone?: () => void;
}) {
  // the form can be on the page twice (the box, and the Status card's dialog)
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = asAdmin
        ? await adminChange({
            caseId,
            kind: onHold ? "resume" : "hold",
            finish: onHold ? undefined : "both",
            note: reason,
          })
        : await setHold({ caseId, on: !onHold, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(onHold ? "The case is off hold." : "The case is on hold.");
      setReason("");
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border p-4">
      <p className="text-sm font-medium">
        {onHold ? "Take the case off hold" : "Put the case on hold"}
      </p>
      <p className="text-sm text-muted-foreground">
        {onHold
          ? "Work resumes today. The planned and contractual finish move forward by the days it was on hold."
          : "It takes effect now and is recorded under your name. When the hold ends, the planned and contractual finish move forward by the days held, and the case goes back to the status its progress gives."}
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor={reasonId}>{onHold ? "Note" : "Reason"} (required)</Label>
        <Textarea
          id={reasonId}
          rows={2}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" variant={onHold ? "default" : "outline"} disabled={isPending}>
          {isPending ? "Saving…" : onHold ? "Take off hold" : "Put on hold"}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { setHold } from "../actions";

/**
 * The PM puts their own case on hold, or takes it off — at once, with a
 * reason, no approval (plan 038). When the hold ends, both finish dates move
 * forward by the days it lasted.
 */
export function HoldForm({ caseId, onHold }: { caseId: string; onHold: boolean }) {
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setHold({ caseId, on: !onHold, reason });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(onHold ? "The case is off hold." : "The case is on hold.");
      setReason("");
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
          : "It takes effect now and is recorded under your name. When the hold ends, the planned and contractual finish move forward by the days held."}
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="hold-reason">{onHold ? "Note" : "Reason"} (required)</Label>
        <Textarea
          id="hold-reason"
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

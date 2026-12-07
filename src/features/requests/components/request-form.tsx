"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { requestChange } from "../actions";
import { FINISH_LABELS } from "../labels";
import type { RequestKind } from "../schema";

/** The PM asks for a new finish date; the admin decides. A hold is the PM's own (HoldForm). */
export function RequestForm({ caseId }: { caseId: string }) {
  const kind: RequestKind = "finish_date";
  const [finish, setFinish] = useState("planned");
  const [newDate, setNewDate] = useState("");
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await requestChange({
        caseId,
        kind,
        finish,
        newDate,
        reason,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Sent to the admin.");
      setReason("");
      setNewDate("");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm font-medium">Ask the admin for a new finish date</p>
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="request-finish">Which finish</Label>
          <NativeSelect
            id="request-finish"
            value={finish}
            onChange={(event) => setFinish(event.target.value)}
            className="w-56"
          >
            {(["planned", "contractual", "both"] as const).map((key) => (
              <option key={key} value={key}>
                {FINISH_LABELS[key]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="request-date">New date</Label>
          <Input
            id="request-date"
            type="date"
            value={newDate}
            onChange={(event) => setNewDate(event.target.value)}
            className="w-44"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="request-reason">Reason (required)</Label>
        <Textarea
          id="request-reason"
          rows={2}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Sending…" : "Send to the admin"}
        </Button>
      </div>
    </form>
  );
}

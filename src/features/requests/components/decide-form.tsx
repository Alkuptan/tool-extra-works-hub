"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { decideRequest } from "../actions";
import { FINISH_LABELS } from "../labels";

/**
 * The admin approves or rejects a waiting request, always with a note. For a
 * date request the finish may be switched; for a hold the admin chooses which
 * finish dates it will move when it ends.
 */
export function DecideForm({
  requestId,
  kind,
  askedFinish,
}: {
  requestId: string;
  kind: string;
  askedFinish: string | null;
}) {
  const [finish, setFinish] = useState(kind === "finish_date" ? (askedFinish ?? "planned") : "");
  // resuming and lowering the progress move no finish date
  const noFinish = kind === "resume" || kind === "lower_progress";
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function decide(approve: boolean) {
    startTransition(async () => {
      const result = await decideRequest({
        requestId,
        approve,
        finish: noFinish || !finish ? undefined : finish,
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(approve ? "Approved." : "Rejected.");
      setNote("");
    });
  }

  const finishes =
    kind === "hold"
      ? (["planned", "contractual", "both", "none"] as const)
      : (["planned", "contractual", "both"] as const);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {noFinish ? null : (
        <NativeSelect
          aria-label={kind === "hold" ? "Dates this hold moves" : "Which finish"}
          value={finish}
          onChange={(event) => setFinish(event.target.value)}
          className="w-52"
        >
          {kind === "hold" ? <option value="">— dates it moves —</option> : null}
          {finishes.map((key) => (
            <option key={key} value={key}>
              {kind === "hold" ? `Moves: ${FINISH_LABELS[key]}` : FINISH_LABELS[key]}
            </option>
          ))}
        </NativeSelect>
      )}
      <Input
        aria-label="Decision note"
        placeholder="Note (required)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="w-56"
      />
      <Button size="sm" disabled={isPending} onClick={() => decide(true)}>
        Approve
      </Button>
      <Button size="sm" variant="outline" disabled={isPending} onClick={() => decide(false)}>
        Reject
      </Button>
    </div>
  );
}

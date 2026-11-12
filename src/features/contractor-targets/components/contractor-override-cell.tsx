"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { overrideContractorTarget } from "../actions";

/** The admin's month-end target for one agreement, in percent, with a note. Empty = the proposal. */
export function ContractorOverrideCell({
  month,
  agreementId,
  current,
}: {
  month: string;
  agreementId: string;
  /** The override in percent, or null. */
  current: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [percent, setPercent] = useState(current === null ? "" : String(current));
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {current === null ? "Change" : "Edit"}
      </Button>
    );
  }
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <Input
        aria-label="Month-end target %"
        type="number"
        min={0}
        max={100}
        step="any"
        placeholder="% (empty = proposal)"
        value={percent}
        onChange={(event) => setPercent(event.target.value)}
        className="h-8"
      />
      <Input
        aria-label="Note"
        placeholder="Note (required)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="h-8"
      />
      <div className="flex gap-1">
        <Button
          size="sm"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await overrideContractorTarget({ month, agreementId, percent, note });
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success("Target saved.");
              setOpen(false);
            })
          }
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { overrideTarget } from "../actions";

/** The admin's override for one case: points to add this month, with a note. Empty clears it. */
export function OverrideCell({
  month,
  caseId,
  current,
}: {
  month: string;
  caseId: string;
  /** The override in points, or null. */
  current: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [points, setPoints] = useState(current === null ? "" : String(current));
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {current === null ? "Override" : "Change"}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Input
        aria-label="Points this month"
        type="number"
        min={0}
        max={100}
        step="any"
        placeholder="points (empty = proposal)"
        value={points}
        onChange={(event) => setPoints(event.target.value)}
        className="h-8"
      />
      <Input
        aria-label="Override note"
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
              const result = await overrideTarget({ month, caseId, points, note });
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success("Override saved.");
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

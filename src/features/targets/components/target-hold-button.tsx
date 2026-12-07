"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setTargetHold } from "../actions";

/** The admin holds one case's target (no target until released), or releases it. */
export function TargetHoldButton({ caseId, held }: { caseId: string; held: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function save(on: boolean) {
    startTransition(async () => {
      const result = await setTargetHold({ caseId, on, note: on ? note : "" });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(on ? "No target on this case until released." : "The target is back.");
        setOpen(false);
        setNote("");
      }
    });
  }

  if (held) {
    return (
      <Button size="sm" variant="ghost" disabled={isPending} onClick={() => save(false)}>
        Release target
      </Button>
    );
  }
  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Hold target
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Input
        aria-label="Why the target is held"
        placeholder="Why (required)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="h-8"
      />
      <div className="flex gap-1">
        <Button size="sm" disabled={isPending} onClick={() => save(true)}>
          Hold
        </Button>
        <Button size="sm" variant="ghost" disabled={isPending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

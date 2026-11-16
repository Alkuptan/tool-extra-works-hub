"use client";

import { useState, useTransition } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { revertChange } from "../actions";

/**
 * "Revert" on one recorded change: shows what will be put back, asks why,
 * and lets the database decide (it refuses if the field was changed again).
 */
export function RevertButton({
  changeId,
  what,
  from,
  to,
}: {
  changeId: string;
  /** e.g. "duration (days) of GS-123 · M4-12" */
  what: string;
  /** The value now (what the change gave it). */
  from: string;
  /** The value it goes back to. */
  to: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await revertChange({ changeId, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Reverted. The old value is back.");
      setOpen(false);
      setNote("");
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Undo2 className="h-3.5 w-3.5" />
        Revert
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Revert this change?</DialogTitle>
              <DialogDescription>
                The {what} goes from <span className="font-medium text-foreground">{from}</span>{" "}
                back to <span className="font-medium text-foreground">{to}</span>. Nothing else is
                touched. If it was changed again since, the tool will refuse and say so.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`revert-note-${changeId}`}>Why (kept in the history)</Label>
              <Textarea
                id={`revert-note-${changeId}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                required
                minLength={3}
                maxLength={500}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || note.trim().length < 3}>
                {isPending ? "Reverting…" : "Revert"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

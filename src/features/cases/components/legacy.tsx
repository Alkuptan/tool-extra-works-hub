"use client";

import { useState, useTransition } from "react";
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
import { cn } from "@/lib/utils";
import { setCaseLegacy } from "../actions";

/** The tag on an old, closed case kept for the record: only an admin can change it. */
export function LegacyTag({ className }: { className?: string }) {
  return (
    <span
      title="Legacy: an old case kept for the record. Only an admin can change it."
      className={cn(
        "inline-block rounded border border-amber-600/50 bg-amber-50 px-1.5 py-0.5 align-middle text-[11px] leading-none font-medium text-amber-800",
        className,
      )}
    >
      Legacy
    </span>
  );
}

/** The admin's switch on the case page: tag the case as legacy, or remove the tag. */
export function LegacySwitch({ caseId, legacy }: { caseId: string; legacy: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setCaseLegacy({ caseId, legacy: !legacy, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(legacy ? "No longer legacy." : "Tagged as legacy.");
      setOpen(false);
      setNote("");
    });
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {legacy ? "Remove legacy tag" : "Mark as legacy"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>
                {legacy ? "Remove the legacy tag?" : "Mark this case as legacy?"}
              </DialogTitle>
              <DialogDescription>
                {legacy
                  ? "Its PM will be able to update it again, like any other case."
                  : "A legacy case is kept for the record. Everyone who sees it now still will, but only an admin can change it."}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="legacy-note">Why (kept in the history)</Label>
              <Textarea
                id="legacy-note"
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
                {isPending ? "Saving…" : legacy ? "Remove the tag" : "Mark as legacy"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

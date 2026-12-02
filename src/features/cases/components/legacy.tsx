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
import { Input } from "@/components/ui/input";
import { applyLegacyRule, setCaseLegacy } from "../actions";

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

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/**
 * The admin's control of which cases are legacy: two dates. Saving re-tags
 * every case that was not tagged by hand, and says how many changed.
 */
export function LegacyRule({
  finishedBefore,
  paidBefore,
}: {
  finishedBefore: string;
  paidBefore: string;
}) {
  const [open, setOpen] = useState(false);
  const [finished, setFinished] = useState(finishedBefore);
  const [paid, setPaid] = useState(paidBefore);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await applyLegacyRule({ finishedBefore: finished, paidBefore: paid, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { tagged, untagged, legacy } = result.data;
      toast.success(
        `Legacy rule applied: ${tagged.toLocaleString("en-GB")} tagged, ${untagged.toLocaleString("en-GB")} untagged. ${legacy.toLocaleString("en-GB")} legacy cases in all.`,
      );
      setOpen(false);
      setNote("");
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Legacy: finished before {shortDate(finishedBefore)}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Which cases are legacy</DialogTitle>
              <DialogDescription>
                A closed case (completed, cancelled, void) or a fees invoice is legacy when it
                finished before the first date. If it has no finish date, it is legacy when it was
                paid before the second date. Open cases are never legacy. Cases you tagged or
                untagged by hand keep what you chose.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="legacy-finished">Finished before</Label>
              <Input
                id="legacy-finished"
                type="date"
                value={finished}
                onChange={(event) => setFinished(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="legacy-paid">No finish date: paid before</Label>
              <Input
                id="legacy-paid"
                type="date"
                value={paid}
                max={finished}
                onChange={(event) => setPaid(event.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">
                Many old cases never had a finish date typed. Keep this date a year or so earlier
                than the first, so a case paid late in a year and finished the next is not tagged
                too early.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="legacy-rule-note">Why (kept in the history)</Label>
              <Textarea
                id="legacy-rule-note"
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
              <Button
                type="submit"
                disabled={isPending || note.trim().length < 3 || paid > finished}
              >
                {isPending ? "Applying…" : "Apply"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

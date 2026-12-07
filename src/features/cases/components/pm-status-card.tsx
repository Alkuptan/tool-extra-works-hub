"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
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
import { NativeSelect } from "@/components/native-select";
import { pmUpdateCase } from "../actions";
import { PM_STATUSES, STATUS_LABELS, type CaseStatus } from "../labels";

/**
 * The Status card at the top of the case page, for the PM who holds the case:
 * a click changes the status, with the same choices and the same action as
 * the Status and notes box (the notes are sent back as they are).
 */
export function PmStatusCard({
  caseId,
  status,
  notes,
  holdReason,
  actionRequired,
  children,
}: {
  caseId: string;
  status: CaseStatus;
  notes: string | null;
  holdReason: string | null;
  actionRequired: string | null;
  /** What the card shows: the status badge. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<CaseStatus>(status);
  const [isPending, startTransition] = useTransition();
  const options = PM_STATUSES.includes(status) ? PM_STATUSES : [status, ...PM_STATUSES];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await pmUpdateCase({
        caseId,
        status: next,
        notes: notes ?? "",
        holdReason: holdReason ?? "",
        actionRequired: actionRequired ?? "",
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Status changed.");
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        className="group flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg border p-3 text-left hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        title="Change status"
        onClick={() => {
          setNext(status);
          setOpen(true);
        }}
      >
        <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          Status
          <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        </span>
        <span className="block min-w-0 text-base font-semibold break-words">{children}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Change status</DialogTitle>
              <DialogDescription>
                Completed comes by itself when you save 100% progress. To put the case on hold or
                resume it, use Finish date and hold on the Status and schedule tab.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pm-status">Status</Label>
              <NativeSelect
                id="pm-status"
                value={next}
                onChange={(event) => setNext(event.target.value as CaseStatus)}
              >
                {options.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || next === status}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

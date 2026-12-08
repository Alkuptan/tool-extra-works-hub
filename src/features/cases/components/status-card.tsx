"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { HoldForm } from "@/features/requests/components/hold-form";
import { adminUpdateCaseField } from "../actions";
import type { CaseStatus } from "../labels";

/**
 * The Status card at the top of the case page. Not started, In progress and
 * Completed follow the progress and are never chosen (0051); a click offers
 * what people do choose: Hold on / off (the PM on their own case, the admin
 * on any), and for the admin Cancelled / VOID or reopening one of those.
 */
export function StatusCard({
  caseId,
  status,
  hold,
  canClose,
  children,
}: {
  caseId: string;
  status: CaseStatus;
  /** Who may put this case on hold or take it off: nobody, its PM, or the admin. */
  hold: "pm" | "admin" | null;
  /** The admin: cancel, void, or reopen. */
  canClose: boolean;
  /** What the card shows: the status badge. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const onHold = status === "hold";
  const holdable =
    hold !== null && (onHold || status === "not_started" || status === "in_progress");
  const closable = canClose && !onHold && status !== "fees";

  const face = (
    <>
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        Status
        {holdable || closable ? (
          <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        ) : null}
      </span>
      <span className="block min-w-0 text-base font-semibold break-words">{children}</span>
    </>
  );
  const box = "flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-left";
  if (!holdable && !closable) return <div className={box}>{face}</div>;

  return (
    <>
      <button
        type="button"
        className={`${box} group cursor-pointer hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none`}
        title={onHold ? "Take off hold" : "Put on hold"}
        onClick={() => setOpen(true)}
      >
        {face}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Status</DialogTitle>
            <DialogDescription>
              Not started, In progress and Completed follow the progress: 0% is Not started, above
              0% In progress, 100% Completed. Record the progress to change them.
            </DialogDescription>
          </DialogHeader>
          {holdable ? (
            <HoldForm
              caseId={caseId}
              onHold={onHold}
              asAdmin={hold === "admin"}
              onDone={() => setOpen(false)}
            />
          ) : null}
          {closable ? (
            <CloseForm caseId={caseId} status={status} onDone={() => setOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The admin cancels or voids a case, or reopens one: its status is then taken from its progress. */
function CloseForm({
  caseId,
  status,
  onDone,
}: {
  caseId: string;
  status: CaseStatus;
  onDone: () => void;
}) {
  const closed = status === "cancelled" || status === "void";
  const [next, setNext] = useState(closed ? "not_started" : "cancelled");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await adminUpdateCaseField({ caseId, field: "status", value: next, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(closed ? "The case is open again." : "Status changed.");
      setNote("");
      onDone();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border p-4">
      <p className="text-sm font-medium">{closed ? "Reopen the case" : "Cancel or void (admin)"}</p>
      {closed ? (
        <p className="text-sm text-muted-foreground">
          The case goes back to the status its progress gives.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="close-status">New status</Label>
          <NativeSelect
            id="close-status"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          >
            <option value="cancelled">Cancelled</option>
            <option value="void">VOID</option>
          </NativeSelect>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="close-note">Note (required)</Label>
        <Textarea
          id="close-note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" variant="outline" disabled={isPending || note.trim().length < 3}>
          {isPending ? "Saving…" : closed ? "Reopen" : "Save"}
        </Button>
      </div>
    </form>
  );
}

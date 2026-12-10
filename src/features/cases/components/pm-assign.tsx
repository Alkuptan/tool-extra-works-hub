"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { assignCase, unassignCase } from "../actions";

const NOBODY = "none";

/**
 * A case's PM as something an admin can click: give the case to a PM, add a
 * second one as shared, or take it away from whoever holds it (they stay on
 * the case history). Used in the All cases list and on the case page's PM card.
 */
export function PmAssign({
  caseId,
  label,
  pmNames,
  pms,
  nobody = "Unassigned",
  locked = false,
  variant = "cell",
  children,
}: {
  caseId: string;
  /** What the case is called in the dialog's title, e.g. its unit. */
  label: string;
  pmNames: string | null;
  pms: { id: string; name: string }[];
  /** What to show when nobody holds it, e.g. "Unassigned · Team 1". */
  nobody?: string;
  /** Completed, cancelled or above 50%: changing the PM asks for a second look. */
  locked?: boolean;
  /** "cell" in a table row; "card" on the case page. */
  variant?: "cell" | "card";
  /** Extra lines under the name on the card (e.g. "from …"). */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [shared, setShared] = useState(false);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const unassign = choice === NOBODY;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!choice) return;
    startTransition(async () => {
      const result = unassign
        ? await unassignCase({ caseId, note })
        : await assignCase({ caseId, pmId: choice, shared, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(unassign ? "Case unassigned." : "Case assigned.");
      setOpen(false);
      setChoice("");
      setShared(false);
      setNote("");
    });
  }

  return (
    <>
      <button
        type="button"
        title="Change the PM"
        onClick={() => setOpen(true)}
        className={cn(
          "group min-w-0 cursor-pointer text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          variant === "card"
            ? "flex flex-col gap-1 rounded-lg border p-3 hover:bg-muted/50"
            : "flex w-full items-center gap-1 rounded-sm hover:underline",
        )}
      >
        {variant === "card" ? (
          <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            PM
            <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
          </span>
        ) : null}
        <span
          className={cn(
            "block min-w-0",
            variant === "card" ? "text-base font-semibold break-words" : "truncate",
            !pmNames && "text-muted-foreground",
          )}
        >
          {pmNames ?? nobody}
        </span>
        {children}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>PM for {label}</DialogTitle>
              <DialogDescription>
                Now: {pmNames ?? "nobody"}. Whoever held it stays on the case history.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`pm-${caseId}`}>Give it to</Label>
              <NativeSelect
                id={`pm-${caseId}`}
                value={choice}
                onChange={(event) => setChoice(event.target.value)}
              >
                <option value="">Choose…</option>
                {pmNames ? <option value={NOBODY}>Nobody (unassign)</option> : null}
                {pms.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {pmNames && choice && !unassign ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={shared} onCheckedChange={(value) => setShared(value === true)} />
                Share it: keep {pmNames} on the case as well
              </label>
            ) : null}
            {locked ? (
              <p className="text-sm text-destructive">
                This case is completed, cancelled or above 50%. Change its PM only if you mean to.
              </p>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor={`pm-note-${caseId}`}>
                Note{unassign ? " (required)" : " (optional)"}
              </Label>
              <Textarea
                id={`pm-note-${caseId}`}
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || !choice || (unassign && note.trim().length < 3)}
              >
                {isPending ? "Saving…" : unassign ? "Unassign" : "Assign"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

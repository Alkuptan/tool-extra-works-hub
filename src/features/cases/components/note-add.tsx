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
import { addCaseNote } from "../actions";
import { latestNote } from "../labels";

/**
 * The Latest note cell of the cases list as something to click: the case's
 * notes open in a box and a new one is typed there, without opening the case.
 * A new note goes on top, with the day and the person's name, and is kept in
 * the change history. Read-only for who may not add (canAdd).
 */
export function NoteAdd({
  caseId,
  label,
  notes,
  canAdd,
}: {
  caseId: string;
  /** What the case is called in the title, e.g. its unit. */
  label: string;
  notes: string | null;
  canAdd: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  // shown at once after saving, before the list itself comes back
  const [saved, setSaved] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const all = saved ?? notes ?? "";
  const latest = latestNote(all);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await addCaseNote({ caseId, note: text });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(result.data.notes);
      setText("");
      setOpen(false);
      toast.success("Note added.");
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={all || (canAdd ? "Add a note" : "")}
        aria-label={`Notes of ${label}`}
        className="block w-full truncate rounded px-1 py-0.5 text-left hover:bg-muted"
      >
        {latest ?? <span className="text-muted-foreground">{canAdd ? "Add a note" : "—"}</span>}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Notes · {label}</DialogTitle>
              <DialogDescription>
                {canAdd
                  ? "A new note goes on top, with today's date and your name, and is kept in the case's history."
                  : "The notes of this case, the latest on top."}
              </DialogDescription>
            </DialogHeader>
            {canAdd ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`note-${caseId}`}>New note</Label>
                <Textarea
                  id={`note-${caseId}`}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  autoFocus
                  disabled={isPending}
                />
              </div>
            ) : null}
            <div className="max-h-64 overflow-y-auto rounded-lg border p-3 text-sm whitespace-pre-wrap">
              {all || <span className="text-muted-foreground">No notes yet.</span>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Close
              </Button>
              {canAdd ? (
                <Button type="submit" disabled={isPending || text.trim().length < 2}>
                  {isPending ? "Saving…" : "Add note"}
                </Button>
              ) : null}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

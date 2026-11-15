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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { adminUpdateCaseField } from "../actions";
import {
  BD_GROUP_LABELS,
  CATEGORY_LABELS,
  FEE_TYPE_LABELS,
  RECORD_CLASS_LABELS,
  STATUS_LABELS,
  STREAM_LABELS,
} from "../labels";
import { ADMIN_FIELDS, type AdminField } from "../schema";

const CHOICES: Record<string, Record<string, string>> = {
  stream: STREAM_LABELS,
  category: CATEGORY_LABELS,
  fee_type: FEE_TYPE_LABELS,
  record_class: RECORD_CLASS_LABELS,
  status: STATUS_LABELS,
  bd_group: BD_GROUP_LABELS,
};

/**
 * One figure of a case, as a small box: label above, value below. For an
 * admin, a box whose `field` is given opens a dialog to change that field —
 * one field at a time and never without a note, so the change, who made it
 * and why all land in the history. An imported figure changed here is marked
 * "overridden": later imports report a difference instead of replacing it.
 */
export function EditableField({
  caseId,
  label,
  children,
  field,
  value,
  canEdit = false,
  big = false,
  className,
}: {
  caseId: string;
  label: string;
  /** What is shown. */
  children: React.ReactNode;
  /** The field this box changes; none = read only (a calculated figure). */
  field?: AdminField;
  /** The stored value, as text, to start the dialog from. */
  value?: string | null;
  canEdit?: boolean;
  /** The glance cards at the top are larger. */
  big?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState(value ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const editable = canEdit && field !== undefined;

  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {label}
        {editable ? (
          <Pencil className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        ) : null}
      </span>
      <span
        className={cn("block min-w-0 break-words", big ? "text-base font-semibold" : "text-sm")}
      >
        {children}
      </span>
    </>
  );
  const box = cn(
    "flex min-w-0 flex-col gap-1 rounded-lg border text-left",
    big ? "p-3" : "px-3 py-2",
    className,
  );

  if (!editable) return <div className={box}>{body}</div>;

  const kind = ADMIN_FIELDS[field].kind;
  const choices = CHOICES[kind];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!field) return;
    startTransition(async () => {
      const result = await adminUpdateCaseField({ caseId, field, value: next, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${ADMIN_FIELDS[field].label} changed.`);
      setNote("");
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        className={cn(
          box,
          "group cursor-pointer hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        )}
        title={`Change ${ADMIN_FIELDS[field].label.toLowerCase()}`}
        onClick={() => {
          setNext(value ?? "");
          setOpen(true);
        }}
      >
        {body}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Change {ADMIN_FIELDS[field].label.toLowerCase()}</DialogTitle>
              <DialogDescription>
                The change, who made it and why are kept in the case history.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`edit-${field}`}>New value</Label>
              {choices ? (
                <NativeSelect
                  id={`edit-${field}`}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                >
                  <option value="">— none —</option>
                  {Object.entries(choices).map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  id={`edit-${field}`}
                  type={kind === "date" ? "date" : kind === "number" ? "number" : "text"}
                  step={kind === "number" ? "any" : undefined}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                  autoFocus
                />
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`edit-${field}-note`}>Note (required)</Label>
              <Textarea
                id={`edit-${field}-note`}
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Why is this being changed?"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || note.trim().length < 3}>
                {isPending ? "Saving…" : "Save change"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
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
import { adminUpdateCaseField } from "../actions";

/**
 * The admin's quick way to add the client's email on a case whose unit has no
 * record in Units (so there is no unit to keep it on): it is saved on this
 * case only. Cases of a known unit use the unit's dialog instead.
 */
export function CaseClientEmail({ caseId, email }: { caseId: string; email: string | null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(email ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const has = Boolean((email ?? "").trim());

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await adminUpdateCaseField({
        caseId,
        field: "client_email",
        value: value.trim(),
        note: note.trim() || (has ? "Client email changed" : "Client email added"),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Client email saved on this case.");
      setOpen(false);
      setNote("");
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Mail className="h-3.5 w-3.5" />
        {has ? "Client email" : "Add client email"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Client email</DialogTitle>
              <DialogDescription>
                This case&apos;s unit is not in the Units list, so the email is saved on this case
                only.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`ce-${caseId}`}>Client emails</Label>
              <Input
                id={`ce-${caseId}`}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder="name@example.com; second@example.com"
                maxLength={1000}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`ce-note-${caseId}`}>Note (optional)</Label>
              <Input
                id={`ce-note-${caseId}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || !value.trim()}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

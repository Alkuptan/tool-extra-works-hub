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
import { setUnitClient } from "../actions";

/**
 * The admin's quick way to add or change a unit's client name and emails,
 * from wherever the gap is noticed (a case page, the unit's newsletter page).
 * It is the same record as on the Units screen: saved on the unit, used on
 * every case of the unit, in the emails and on the newsletter.
 */
export function UnitClientDialog({
  unitId,
  unitCode,
  clientName,
  clientEmails,
}: {
  unitId: string;
  unitCode: string;
  /** What is known now (the unit's own, else what the case carries). */
  clientName: string | null;
  clientEmails: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(clientName ?? "");
  const [emails, setEmails] = useState(clientEmails ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const has = Boolean((clientEmails ?? "").trim());

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setUnitClient({
        unitId,
        clientName: name,
        clientEmails: emails,
        note: note.trim() || (has ? "Client contact changed" : "Client email added"),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const n = result.data.cases;
      toast.success(`Saved on unit ${unitCode} and its ${n} case${n === 1 ? "" : "s"}.`);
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
              <DialogTitle>Client of unit {unitCode}</DialogTitle>
              <DialogDescription>
                Saved on the unit, so every case of this unit, the client emails and the newsletter
                use it, and an iGouna import never replaces it.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`uc-name-${unitId}`}>Client name</Label>
              <Input
                id={`uc-name-${unitId}`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={300}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`uc-emails-${unitId}`}>Client emails</Label>
              <Input
                id={`uc-emails-${unitId}`}
                value={emails}
                onChange={(event) => setEmails(event.target.value)}
                placeholder="name@example.com; second@example.com"
                maxLength={1000}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                More than one address: separate them with a semicolon.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`uc-note-${unitId}`}>Note (optional)</Label>
              <Input
                id={`uc-note-${unitId}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={has ? "Client contact changed" : "Client email added"}
                maxLength={1000}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || (!name.trim() && !emails.trim())}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setUnitClient } from "../actions";

/** Admin: the unit's client name and emails, used on every case of the unit. */
export function UnitClientForm({
  unitId,
  clientName,
  clientEmails,
}: {
  unitId: string;
  clientName: string | null;
  clientEmails: string | null;
}) {
  const [name, setName] = useState(clientName ?? "");
  const [emails, setEmails] = useState(clientEmails ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setUnitClient({ unitId, clientName: name, clientEmails: emails, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        name.trim() || emails.trim()
          ? `Saved on the unit and its ${result.data.cases} case${result.data.cases === 1 ? "" : "s"}.`
          : "Cleared. The unit follows iGouna again from the next import.",
      );
      setNote("");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="unit-client-name">Client name</Label>
          <Input
            id="unit-client-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="unit-client-emails">Client emails (separate with ;)</Label>
          <Input
            id="unit-client-emails"
            value={emails}
            onChange={(event) => setEmails(event.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="unit-client-note">Note (required)</Label>
        <Input
          id="unit-client-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Used on every case of this unit, in the emails and on the newsletter. An import never
        replaces it or asks about it. Leave both empty to follow iGouna.
      </p>
      <div>
        <Button type="submit" disabled={isPending || note.trim().length < 3}>
          {isPending ? "Saving…" : "Save client"}
        </Button>
      </div>
    </form>
  );
}

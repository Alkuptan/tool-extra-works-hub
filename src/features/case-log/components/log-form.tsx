"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { logCaseEntry, removeLogEntry } from "../actions";
import { LOG_KINDS, type LogKind } from "../schema";

/** Record an update sent, a baseline, an appreciation or an escalation. */
export function LogForm({ caseId, today }: { caseId: string; today: string }) {
  const [kind, setKind] = useState<LogKind>("update");
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await logCaseEntry({ caseId, kind, on, note });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(`${LOG_KINDS[kind]} recorded.`);
          setNote("");
        });
      }}
    >
      <NativeSelect
        aria-label="What"
        value={kind}
        onChange={(e) => setKind(e.target.value as LogKind)}
        className="w-44"
      >
        {Object.entries(LOG_KINDS).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </NativeSelect>
      <Input
        aria-label="Date"
        type="date"
        value={on}
        max={today}
        onChange={(e) => setOn(e.target.value)}
        className="w-40"
      />
      <Input
        aria-label="Note"
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-64"
      />
      <Button type="submit" disabled={isPending || !on}>
        Record
      </Button>
    </form>
  );
}

/** The admin removes a wrong entry; the reason goes into the change history. */
export function RemoveLogEntry({ id }: { id: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={isPending}
      onClick={() => {
        const note = window.prompt("Why remove this entry?");
        if (!note) return;
        startTransition(async () => {
          const result = await removeLogEntry({ id, note });
          if (!result.ok) toast.error(result.error);
          else toast.success("Removed.");
        });
      }}
    >
      Remove
    </Button>
  );
}

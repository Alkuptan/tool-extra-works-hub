"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { assignCase } from "../actions";

export type PmOption = { id: string; name: string };

/** Admin only. Hands the case to a PM, or adds a second PM as shared. */
export function AssignForm({
  caseId,
  pms,
  locked,
  hasHolder,
}: {
  caseId: string;
  pms: PmOption[];
  /** Locked-PM rule: completed, cancelled or above 50% — warn first. */
  locked: boolean;
  hasHolder: boolean;
}) {
  const [pmId, setPmId] = useState("");
  const [shared, setShared] = useState(false);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!pmId) {
      toast.error("Choose a project manager.");
      return;
    }
    startTransition(async () => {
      const result = await assignCase({ caseId, pmId, shared, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setPmId("");
      setNote("");
      setConfirmed(false);
      toast.success(shared ? "Project manager added as shared." : "Case assigned.");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="assign-pm">Project manager</Label>
        <NativeSelect id="assign-pm" value={pmId} onChange={(event) => setPmId(event.target.value)}>
          <option value="">— choose —</option>
          {pms.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      {hasHolder ? (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={shared} onCheckedChange={(checked) => setShared(checked === true)} />
          Add as a second, shared PM (otherwise the present PM hands the case over)
        </label>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="assign-note">Note</Label>
        <Input
          id="assign-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Optional handover note"
        />
      </div>
      {locked && hasHolder && !shared ? (
        <label className="flex items-start gap-2 rounded-md border border-destructive/40 p-3 text-sm">
          <Checkbox
            checked={confirmed}
            onCheckedChange={(checked) => setConfirmed(checked === true)}
            className="mt-0.5"
          />
          <span>
            This case is completed, cancelled or more than 50% done. Tick to confirm the handover.
          </span>
        </label>
      ) : null}
      <div>
        <Button
          type="submit"
          disabled={isPending || !pmId || (locked && hasHolder && !shared && !confirmed)}
        >
          {isPending ? "Saving…" : "Assign"}
        </Button>
      </div>
    </form>
  );
}

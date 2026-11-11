"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { bulkHandover } from "../actions";
import type { PmOption } from "./assign-form";

export type HandoverSource = PmOption & { openCases: number };

/** Moves every open case of a leaving PM to another PM. The former PM stays on each case's history. */
export function BulkHandoverForm({ from, to }: { from: HandoverSource[]; to: PmOption[] }) {
  const [fromPmId, setFromPmId] = useState("");
  const [toPmId, setToPmId] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const source = from.find((pm) => pm.id === fromPmId);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await bulkHandover({ fromPmId, toPmId, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setFromPmId("");
      setToPmId("");
      setNote("");
      setConfirmed(false);
      toast.success(`${result.data.moved} case${result.data.moved === 1 ? "" : "s"} handed over.`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="handover-from">From</Label>
          <NativeSelect
            id="handover-from"
            value={fromPmId}
            onChange={(event) => {
              setFromPmId(event.target.value);
              setConfirmed(false);
            }}
          >
            <option value="">— choose —</option>
            {from.map((pm) => (
              <option key={pm.id} value={pm.id}>
                {pm.name} ({pm.openCases} open)
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="handover-to">To</Label>
          <NativeSelect
            id="handover-to"
            value={toPmId}
            onChange={(event) => setToPmId(event.target.value)}
          >
            <option value="">— choose —</option>
            {to
              .filter((pm) => pm.id !== fromPmId)
              .map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name}
                </option>
              ))}
          </NativeSelect>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="handover-note">Handover note (required)</Label>
        <Input
          id="handover-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Left the department on 30 Nov"
        />
      </div>
      {source ? (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={confirmed}
            onCheckedChange={(checked) => setConfirmed(checked === true)}
          />
          Move all {source.openCases} open case{source.openCases === 1 ? "" : "s"} of {source.name}
        </label>
      ) : null}
      <div>
        <Button
          type="submit"
          variant="destructive"
          disabled={isPending || !fromPmId || !toPmId || note.trim().length < 3 || !confirmed}
        >
          {isPending ? "Moving…" : "Hand over"}
        </Button>
      </div>
    </form>
  );
}

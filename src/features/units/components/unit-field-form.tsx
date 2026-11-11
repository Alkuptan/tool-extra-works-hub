"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { updateUnitField } from "../actions";
import { UNIT_FIELDS, type UnitField } from "../schema";

export function UnitFieldForm({
  unitId,
  currentValues,
}: {
  unitId: string;
  currentValues: Partial<Record<UnitField, string | null>>;
}) {
  const [field, setField] = useState<UnitField>("delivery_date");
  const [value, setValue] = useState(currentValues.delivery_date ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const kind = UNIT_FIELDS[field].kind;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateUnitField({ unitId, field, value, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setNote("");
      toast.success(`${UNIT_FIELDS[field].label} changed.`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="unit-field">Field</Label>
          <NativeSelect
            id="unit-field"
            value={field}
            onChange={(event) => {
              const next = event.target.value as UnitField;
              setField(next);
              setValue(currentValues[next] ?? "");
            }}
          >
            {(Object.keys(UNIT_FIELDS) as UnitField[]).map((key) => (
              <option key={key} value={key}>
                {UNIT_FIELDS[key].label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="unit-value">New value</Label>
          <Input
            id="unit-value"
            type={kind === "date" ? "date" : kind === "number" ? "number" : "text"}
            step={kind === "number" ? "any" : undefined}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="unit-note">Note (required)</Label>
        <Textarea
          id="unit-note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Where does this value come from?"
          required
        />
      </div>
      <div>
        <Button type="submit" disabled={isPending || note.trim().length < 3}>
          {isPending ? "Saving…" : "Save change"}
        </Button>
      </div>
    </form>
  );
}

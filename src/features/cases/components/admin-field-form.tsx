"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { adminUpdateCaseField } from "../actions";
import {
  CATEGORY_LABELS,
  FEE_TYPE_LABELS,
  RECORD_CLASS_LABELS,
  STATUS_LABELS,
  STREAM_LABELS,
  BD_GROUP_LABELS,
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
 * Admin only. One field at a time, and never without a note: the change, who
 * made it and why all land in the change history. An imported figure changed
 * here is marked "overridden", so later imports report a difference instead of
 * replacing it.
 */
export function AdminFieldForm({
  caseId,
  currentValues,
}: {
  caseId: string;
  currentValues: Partial<Record<AdminField, string | null>>;
}) {
  const [field, setField] = useState<AdminField>("stream");
  const [value, setValue] = useState(currentValues.stream ?? "");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  const kind = ADMIN_FIELDS[field].kind;
  const choices = CHOICES[kind];

  function pick(next: AdminField) {
    setField(next);
    setValue(currentValues[next] ?? "");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await adminUpdateCaseField({ caseId, field, value, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setNote("");
      toast.success(`${ADMIN_FIELDS[field].label} changed.`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="admin-field">Field</Label>
          <NativeSelect
            id="admin-field"
            value={field}
            onChange={(event) => pick(event.target.value as AdminField)}
          >
            {(Object.keys(ADMIN_FIELDS) as AdminField[]).map((key) => (
              <option key={key} value={key}>
                {ADMIN_FIELDS[key].label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="admin-value">New value</Label>
          {choices ? (
            <NativeSelect
              id="admin-value"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            >
              <option value="">— none —</option>
              {Object.entries(choices).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          ) : (
            <Input
              id="admin-value"
              type={kind === "date" ? "date" : kind === "number" ? "number" : "text"}
              step={kind === "number" ? "any" : undefined}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="admin-note">Note (required)</Label>
        <Textarea
          id="admin-note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Why is this being changed?"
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

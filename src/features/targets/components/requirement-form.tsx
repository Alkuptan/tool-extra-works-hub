"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setRequirement } from "../actions";

const STREAMS = [
  { key: "after_delivery", label: "After Delivery" },
  { key: "before_delivery", label: "Before Delivery" },
] as const;

/** The month's revenue requirement per stream, EGP before VAT. */
export function RequirementForm({
  month,
  values,
  locked,
}: {
  month: string;
  values: Record<string, number>;
  locked: boolean;
}) {
  const [amounts, setAmounts] = useState<Record<string, string>>(
    Object.fromEntries(
      STREAMS.map((s) => [s.key, values[s.key] !== undefined ? String(values[s.key]) : ""]),
    ),
  );
  const [isPending, startTransition] = useTransition();

  function save(stream: string) {
    startTransition(async () => {
      const result = await setRequirement({ month, stream, amount: amounts[stream] });
      if (!result.ok) toast.error(result.error);
      else toast.success("Requirement saved. Generate again to apply it.");
    });
  }

  return (
    <div className="flex flex-wrap gap-6">
      {STREAMS.map((s) => (
        <div key={s.key} className="flex flex-col gap-2">
          <Label htmlFor={`req-${s.key}`}>{s.label} requirement (EGP before VAT)</Label>
          <div className="flex gap-2">
            <Input
              id={`req-${s.key}`}
              type="number"
              min={0}
              step="any"
              value={amounts[s.key]}
              disabled={locked}
              onChange={(event) => setAmounts({ ...amounts, [s.key]: event.target.value })}
              className="w-48"
            />
            <Button
              variant="outline"
              disabled={locked || isPending || amounts[s.key] === ""}
              onClick={() => save(s.key)}
            >
              Save
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

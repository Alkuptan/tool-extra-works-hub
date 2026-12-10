"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DURATION_MOST_DAYS } from "../schema";
import { adminUpdateCaseField } from "../actions";

/**
 * The contractual duration of a case, typed in its row of the cases list by
 * the admin (plan 051). It is saved as any other change the admin makes to a
 * case: on the case's history, revertible from the Activity log. The action
 * and the database refuse anyone else.
 */
export function DaysInput({
  caseId,
  label,
  days,
}: {
  caseId: string;
  /** What the case is called, for the box's name. */
  label: string;
  days: number | null;
}) {
  const stored = days === null ? "" : String(days);
  const [value, setValue] = useState(stored);
  const [saved, setSaved] = useState(stored);
  const [isPending, startTransition] = useTransition();
  const typed = value.trim();
  const unchanged = typed === saved;

  function save() {
    const number = Number(typed);
    if (typed !== "" && (!Number.isInteger(number) || number < 1 || number > DURATION_MOST_DAYS)) {
      toast.error(`Days are a whole number from 1 to ${DURATION_MOST_DAYS}.`);
      return;
    }
    startTransition(async () => {
      const result = await adminUpdateCaseField({
        caseId,
        field: "contractual_duration_days",
        value: typed,
        note: "Contractual duration typed on the cases list",
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSaved(typed);
      toast.success(typed ? `${label}: ${typed} contractual days.` : `${label}: no duration.`);
    });
  }

  return (
    <form
      className="flex items-center justify-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!unchanged) save();
      }}
    >
      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={DURATION_MOST_DAYS}
        step={1}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-label={`Contractual days of ${label}`}
        placeholder="—"
        className="h-8 w-16 text-right"
        disabled={isPending}
      />
      {unchanged ? null : (
        <Button type="submit" size="sm" disabled={isPending}>
          Save days
        </Button>
      )}
    </form>
  );
}

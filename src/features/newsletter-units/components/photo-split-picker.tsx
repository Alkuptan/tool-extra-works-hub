"use client";

/**
 * How two photos share the photo layout: one above the other, or side by side.
 *
 * Only two photos have a choice to make — one fills the area, and three or more
 * already sit in two columns — so the page shows this only then.
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setPhotoSplit } from "../schedule-plan-actions";

type Split = "stacked" | "side_by_side";

const CHOICES: { value: Split; label: string }[] = [
  { value: "stacked", label: "One above the other" },
  { value: "side_by_side", label: "Side by side" },
];

export function PhotoSplitPicker({
  unitId,
  split: initial,
  canEdit,
}: {
  unitId: string;
  split: Split;
  canEdit: boolean;
}) {
  const [split, setSplit] = useState<Split>(initial);
  const [pending, startTransition] = useTransition();

  function choose(next: Split) {
    if (next === split) return;
    const previous = split;
    setSplit(next);
    startTransition(async () => {
      const result = await setPhotoSplit({ unitId, split: next });
      if (!result.ok) {
        setSplit(previous);
        toast.error(result.error);
        return;
      }
      toast.success(
        next === "side_by_side"
          ? "The two photos now sit side by side."
          : "The two photos now sit one above the other.",
      );
    });
  }

  return (
    <fieldset className="mb-2 space-y-1">
      <legend className="text-xs font-medium">The two photos</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {CHOICES.map((choice) => (
          <label key={choice.value} className="flex cursor-pointer items-center gap-1.5 text-xs">
            <input
              type="radio"
              name={`photo-split-${unitId}`}
              checked={split === choice.value}
              disabled={!canEdit || pending}
              onChange={() => choose(choice.value)}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

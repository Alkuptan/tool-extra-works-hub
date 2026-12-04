"use client";

/**
 * Is this unit meant to have a timeline?
 *
 * A decision the tool cannot work out for itself. Without it, "no schedule" and
 * "deliberately no schedule" are the same thing, and across 152 units that makes
 * "what still needs building" unanswerable.
 *
 * Once a timeline exists the question becomes which layout to send: the
 * timeline, or photos only with the timeline kept for later (plan 030).
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setSchedulePlan } from "../schedule-plan-actions";

type Plan = "photos_only" | "timeline" | null;

const CHOICES: { value: Plan; label: string; hint: string }[] = [
  { value: null, label: "Not decided", hint: "Shows up as still needing a look." },
  { value: "timeline", label: "Needs a timeline", hint: "Listed until one is built." },
  { value: "photos_only", label: "Photos only", hint: "Never asked about again." },
];

export function SchedulePlanPicker({
  unitId,
  plan: initialPlan,
  schedulesBuilt,
  canEdit,
}: {
  unitId: string;
  plan: Plan;
  schedulesBuilt: number;
  canEdit: boolean;
}) {
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [pending, startTransition] = useTransition();

  function choose(next: Plan) {
    const previous = plan;
    setPlan(next);
    startTransition(async () => {
      const result = await setSchedulePlan({ unitId, plan: next });
      if (!result.ok) {
        setPlan(previous);
        toast.error(result.error);
        return;
      }
      toast.success(
        schedulesBuilt > 0
          ? next === "photos_only"
            ? "The newsletter now shows photos only. The timeline is kept."
            : "The newsletter shows the timeline again."
          : next === "photos_only"
            ? "Marked photos only — it will not be listed as missing a timeline."
            : next === "timeline"
              ? "Listed as needing a timeline."
              : "Back to undecided.",
      );
    });
  }

  // A timeline is built: the choice is which layout the newsletter uses.
  if (schedulesBuilt > 0) {
    const photosOnly = plan === "photos_only";
    const built =
      schedulesBuilt === 1
        ? "One quotation has a timeline."
        : `${schedulesBuilt} quotations have a timeline.`;
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-xs">{built} Which layout goes to the client?</p>
        <div className="flex flex-col gap-1">
          {[
            {
              on: !photosOnly,
              // keep "timeline" rather than undecided, so the choice is on record
              value: "timeline" as Plan,
              label: "With the timeline",
              hint: "The bars, then up to two photos.",
            },
            {
              on: photosOnly,
              value: "photos_only" as Plan,
              label: "Photos only",
              hint: "Up to six photos. The timeline is kept and comes back when you switch.",
            },
          ].map((choice) => (
            <label
              key={String(choice.value)}
              className="hover:bg-muted/50 flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-sm"
            >
              <input
                type="radio"
                name={`schedule-layout-${unitId}`}
                className="mt-1"
                checked={choice.on}
                disabled={!canEdit || pending}
                onChange={() => choose(choice.value)}
              />
              <span>
                {choice.label}
                <span className="text-muted-foreground block text-xs">{choice.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">No timeline built yet. Which is it?</p>
      <div className="flex flex-col gap-1">
        {CHOICES.map((choice) => (
          <label
            key={String(choice.value)}
            className="hover:bg-muted/50 flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-sm"
          >
            <input
              type="radio"
              name={`schedule-plan-${unitId}`}
              className="mt-1"
              checked={plan === choice.value}
              disabled={!canEdit || pending}
              onChange={() => choose(choice.value)}
            />
            <span>
              {choice.label}
              <span className="text-muted-foreground block text-xs">{choice.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

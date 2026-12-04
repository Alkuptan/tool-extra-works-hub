"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { setUnitHold } from "../hold-actions";

/**
 * "Take off hold", beside the On hold mark on the Units list. The same step as
 * the Hold box on the unit's own page; here so a unit can come out of hold
 * without opening it. Asks first: one click on a list is easy to make by
 * mistake, and the reason is lost with the mark.
 */
export function HoldRelease({
  unitId,
  displayName,
  reason,
}: {
  unitId: string;
  displayName: string;
  reason: string;
}) {
  const [pending, startTransition] = useTransition();

  function release() {
    if (
      !window.confirm(
        `Take ${displayName}'s newsletter off hold?\n\nIt was on hold for: ${reason}\n\nThe cases are not changed.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await setUnitHold({ unitId, hold: false, reason: "" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${displayName}: hold taken off.`);
    });
  }

  return (
    <button
      type="button"
      onClick={release}
      disabled={pending}
      className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2 disabled:opacity-50"
      aria-label={`Take ${displayName} off hold`}
    >
      {pending ? "Taking off…" : "Take off hold"}
    </button>
  );
}

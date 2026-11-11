"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setFinanceForViewers } from "../actions";

/** The admin's switch: may viewers see finance figures? PMs never do. */
export function FinanceViewerSwitch({ on }: { on: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span>
        Viewers {on ? <strong>can</strong> : <strong>cannot</strong>} see finance figures. PMs never
        can.
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await setFinanceForViewers({ on: !on });
            if (!result.ok) toast.error(result.error);
            else toast.success(on ? "Hidden from viewers." : "Shown to viewers.");
          })
        }
      >
        {on ? "Hide from viewers" : "Show to viewers"}
      </Button>
    </div>
  );
}

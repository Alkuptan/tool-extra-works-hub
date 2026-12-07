"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateTargets, issueTargets, recalculateTargets } from "../actions";

/**
 * Generate, reset and recalculate (everyone or chosen PMs), and Issue.
 * An issued month can still be recalculated until it ends: it stays issued
 * and the PMs see the new figures at once.
 */
export function MonthActions({
  month,
  generated,
  issued,
  overrides,
  pms,
}: {
  month: string;
  generated: boolean;
  issued: boolean;
  /** How many cases carry a hand-typed target; a full reset starts without them. */
  overrides: number;
  /** The PMs a recalculation can be limited to. */
  pms: { id: string; name: string }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [everyone, setEveryone] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);

  function generate() {
    startTransition(async () => {
      const result = await generateTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success(`Targets proposed for ${result.data.cases} cases.`);
    });
  }

  function recalculate() {
    if (!everyone && chosen.length === 0) {
      toast.error("Choose at least one PM, or every PM.");
      return;
    }
    const who = everyone ? "every PM" : `${chosen.length} PM${chosen.length === 1 ? "" : "s"}`;
    const lost =
      everyone && overrides > 0
        ? ` The ${overrides} target(s) typed by hand will not carry over.`
        : !everyone
          ? " Targets typed by hand on their cases are cleared; the other PMs keep theirs."
          : "";
    const seen = issued ? " The month is issued: the PMs see the new targets at once." : "";
    if (!window.confirm(`Reset and recalculate the targets of ${who}?${lost}${seen}`)) return;
    startTransition(async () => {
      const result = await recalculateTargets({ month, pmIds: everyone ? [] : chosen });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`Recalculated for ${result.data.cases} cases.`);
        setOpen(false);
      }
    });
  }

  function issue() {
    if (!window.confirm("Issue this month? Each PM then sees their targets.")) return;
    startTransition(async () => {
      const result = await issueTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success("Issued. PMs now see their targets.");
    });
  }

  if (!generated) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button onClick={generate} disabled={isPending}>
          Generate targets
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen(!open)} disabled={isPending} variant="outline">
          Reset and recalculate
        </Button>
        {!issued ? (
          <Button onClick={issue} disabled={isPending}>
            Issue the month
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="flex flex-col gap-3 rounded-lg border p-3 text-sm">
          <p className="text-muted-foreground">
            Works the targets out again from the progress each case started the month with, the
            dates and the requirement as they are now.
          </p>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="recalculate-who"
              checked={everyone}
              onChange={() => setEveryone(true)}
            />
            Every PM (a fresh set for the whole month)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="recalculate-who"
              checked={!everyone}
              onChange={() => setEveryone(false)}
            />
            Only the PMs I choose (the others keep their targets)
          </label>
          {!everyone ? (
            <div
              className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3"
              role="group"
              aria-label="PMs to recalculate"
            >
              {pms.map((pm) => (
                <label key={pm.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={chosen.includes(pm.id)}
                    onChange={(event) =>
                      setChosen(
                        event.target.checked
                          ? [...chosen, pm.id]
                          : chosen.filter((id) => id !== pm.id),
                      )
                    }
                  />
                  {pm.name}
                </label>
              ))}
            </div>
          ) : null}
          <div>
            <Button onClick={recalculate} disabled={isPending}>
              {isPending ? "Working…" : "Recalculate"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

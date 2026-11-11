"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateTargets, issueTargets } from "../actions";

/** Generate (again) and Issue. Issuing fixes the month and shows it to the PMs. */
export function MonthActions({
  month,
  generated,
  overrides,
}: {
  month: string;
  generated: boolean;
  /** How many cases carry an override; regenerating starts a fresh proposal without them. */
  overrides: number;
}) {
  const [isPending, startTransition] = useTransition();

  function generate() {
    if (
      overrides > 0 &&
      !window.confirm(
        `Generating again makes a fresh proposal; the ${overrides} override(s) on the current one will not carry over. Continue?`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await generateTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success(`Targets proposed for ${result.data.cases} cases.`);
    });
  }

  function issue() {
    if (!window.confirm("Issue this month? The targets are then fixed and each PM sees theirs."))
      return;
    startTransition(async () => {
      const result = await issueTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success("Issued. PMs now see their targets.");
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={generate} disabled={isPending} variant={generated ? "outline" : "default"}>
        {generated ? "Generate again" : "Generate targets"}
      </Button>
      {generated ? (
        <Button onClick={issue} disabled={isPending}>
          Issue the month
        </Button>
      ) : null}
    </div>
  );
}

"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateContractorTargets, issueContractorTargets } from "../actions";

/** Generate (again) and Issue. Issuing fixes the month. */
export function ContractorMonthActions({
  month,
  generated,
  overrides,
}: {
  month: string;
  generated: boolean;
  overrides: number;
}) {
  const [isPending, startTransition] = useTransition();

  function generate() {
    if (
      overrides > 0 &&
      !window.confirm(
        `Generating again makes a fresh proposal; the ${overrides} change(s) on the current one will not carry over. Continue?`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await generateContractorTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success(`Targets proposed for ${result.data.agreements} agreements.`);
    });
  }

  function issue() {
    if (!window.confirm("Issue this month? The contractor targets are then fixed.")) return;
    startTransition(async () => {
      const result = await issueContractorTargets({ month });
      if (!result.ok) toast.error(result.error);
      else toast.success("Issued.");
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

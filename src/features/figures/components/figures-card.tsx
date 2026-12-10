"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { workOutFiguresAgain } from "../actions";
import type { FiguresHealth } from "../schema";

const HEADLINE: Record<FiguresHealth, string> = {
  never: "The saved figures have not been worked out yet.",
  late: "The saved figures were last worked out more than a day ago. The job may have stopped.",
  differs: "The last check found saved figures that differ from the live calculation.",
  ok: "The saved figures are up to date.",
};

/**
 * The admin's view of the saved case figures (plan 054): when they were last
 * worked out, how many cases wait, what the last check found, and a button to
 * ask for everything again. Dates arrive formatted from the server.
 */
export function FiguresCard({
  health,
  fullAt,
  waiting,
  check,
  redoAsked,
}: {
  health: FiguresHealth;
  /** "10 Dec 2026, 14:05" or null. */
  fullAt: string | null;
  waiting: number;
  /** e.g. "10 Dec 2026, 14:05: 300 cases looked at, 0 differ" or null. */
  check: string | null;
  redoAsked: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const warn = health === "late" || health === "differs";

  function ask() {
    startTransition(async () => {
      const result = await workOutFiguresAgain();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Every case will be worked out again within 10 minutes.");
    });
  }

  return (
    <section
      aria-label="Saved case figures"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 text-sm ${
        warn ? "border-destructive/50 bg-destructive/5" : ""
      }`}
    >
      <div className="space-y-1">
        <p className="font-medium">Saved case figures</p>
        <p className={warn ? "text-destructive" : "text-muted-foreground"}>{HEADLINE[health]}</p>
        <p className="text-muted-foreground">
          Every case last worked out: {fullAt ?? "never"}. Waiting now:{" "}
          {waiting.toLocaleString("en-GB")}.{check ? ` Last check ${check}.` : ""}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={ask} disabled={isPending || redoAsked}>
        {redoAsked ? "Asked: within 10 minutes" : "Work out again"}
      </Button>
    </section>
  );
}

"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { revokeFeedKey } from "../actions";

export function RevokeFeed({ id, label }: { id: string; label: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={() => {
        if (
          !window.confirm(`Revoke the link for ${label}? Their Excel / Power BI stops refreshing.`)
        ) {
          return;
        }
        startTransition(async () => {
          const result = await revokeFeedKey({ id });
          if (!result.ok) toast.error(result.error);
          else toast.success(`The link for ${label} no longer works.`);
        });
      }}
    >
      Revoke
    </Button>
  );
}

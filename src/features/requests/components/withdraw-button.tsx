"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { withdrawRequest } from "../actions";

/** The PM takes back their own request while it still waits. */
export function WithdrawButton({ requestId }: { requestId: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await withdrawRequest({ requestId });
          if (!result.ok) toast.error(result.error);
          else toast.success("Request withdrawn.");
        })
      }
    >
      Withdraw
    </Button>
  );
}

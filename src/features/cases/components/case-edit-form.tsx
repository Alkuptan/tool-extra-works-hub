"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pmUpdateCase } from "../actions";
import type { CaseStatus } from "../labels";

/**
 * Notes, hold reason and action required: the fields a PM owns. The status is
 * not chosen here (0051): it follows the progress, and Hold has its own flow.
 */
export function CaseEditForm({
  caseId,
  status,
  notes,
  holdReason,
  actionRequired,
}: {
  caseId: string;
  status: CaseStatus;
  notes: string | null;
  holdReason: string | null;
  actionRequired: string | null;
}) {
  const [form, setForm] = useState({
    status,
    notes: notes ?? "",
    holdReason: holdReason ?? "",
    actionRequired: actionRequired ?? "",
  });
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await pmUpdateCase({ caseId, ...form });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Case updated.");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {form.status === "hold" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="case-hold">Hold reason (required)</Label>
          <Textarea
            id="case-hold"
            rows={2}
            value={form.holdReason}
            onChange={(event) => setForm({ ...form, holdReason: event.target.value })}
          />
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="case-action">Action required</Label>
        <Textarea
          id="case-action"
          rows={2}
          value={form.actionRequired}
          onChange={(event) => setForm({ ...form, actionRequired: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="case-notes">Notes</Label>
        <Textarea
          id="case-notes"
          rows={4}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
        />
      </div>
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { pmUpdateCase } from "../actions";
import { PM_STATUSES, STATUS_LABELS, STATUS_ORDER, type CaseStatus } from "../labels";

/** Status, notes, hold reason and action required — the fields a PM owns. */
export function CaseEditForm({
  caseId,
  status,
  notes,
  holdReason,
  actionRequired,
  isAdmin,
}: {
  caseId: string;
  status: CaseStatus;
  notes: string | null;
  holdReason: string | null;
  actionRequired: string | null;
  isAdmin: boolean;
}) {
  const [form, setForm] = useState({
    status,
    notes: notes ?? "",
    holdReason: holdReason ?? "",
    actionRequired: actionRequired ?? "",
  });
  const [isPending, startTransition] = useTransition();

  // A PM may keep the present status even when it is one only an admin can set.
  // Hold is entered and left only through a request (0010), so on Hold the
  // status is fixed here, and elsewhere Hold is not offered.
  const options =
    status === "hold"
      ? (["hold"] as CaseStatus[])
      : (isAdmin
          ? STATUS_ORDER
          : STATUS_ORDER.filter((s) => PM_STATUSES.includes(s) || s === status)
        ).filter((s) => s !== "hold");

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
      <div className="flex flex-col gap-2">
        <Label htmlFor="case-status">Status</Label>
        <NativeSelect
          id="case-status"
          value={form.status}
          onChange={(event) => setForm({ ...form, status: event.target.value as CaseStatus })}
          className="sm:w-56"
        >
          {options.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">
          To put the case on Hold or resume it, use Finish date and hold below.
        </p>
      </div>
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

"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { adminChange } from "../actions";
import { FINISH_LABELS } from "../labels";
import type { RequestKind } from "../schema";

/** The admin changes a finish, puts a case on hold or resumes it — directly, with a note. */
export function AdminChangeForm({
  caseId,
  onHold,
  canHold,
}: {
  caseId: string;
  onHold: boolean;
  /** Only a case that is not started or in progress can go on hold. */
  canHold: boolean;
}) {
  const [kind, setKind] = useState<RequestKind>("finish_date");
  const [finish, setFinish] = useState("planned");
  const [newDate, setNewDate] = useState("");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function choose(next: RequestKind) {
    setKind(next);
    setFinish(next === "finish_date" ? "planned" : "");
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await adminChange({
        caseId,
        kind,
        finish: kind === "resume" || !finish ? undefined : finish,
        newDate: kind === "finish_date" ? newDate : undefined,
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Done.");
      // The case's status may have changed, so the choices on offer change too.
      choose("finish_date");
      setNote("");
      setNewDate("");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="admin-change-kind">Change</Label>
          <NativeSelect
            id="admin-change-kind"
            value={kind}
            onChange={(event) => choose(event.target.value as RequestKind)}
            className="w-56"
          >
            <option value="finish_date">A finish date</option>
            {onHold ? <option value="resume">Resume (end the hold)</option> : null}
            {canHold ? <option value="hold">Put on hold</option> : null}
          </NativeSelect>
        </div>
        {kind === "resume" ? null : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="admin-change-finish">
              {kind === "hold" ? "Dates this hold moves" : "Which finish"}
            </Label>
            <NativeSelect
              id="admin-change-finish"
              value={finish}
              onChange={(event) => setFinish(event.target.value)}
              className="w-56"
            >
              {kind === "hold" ? <option value="">— choose —</option> : null}
              {(kind === "hold"
                ? (["planned", "contractual", "both", "none"] as const)
                : (["planned", "contractual", "both"] as const)
              ).map((key) => (
                <option key={key} value={key}>
                  {FINISH_LABELS[key]}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        {kind === "finish_date" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="admin-change-date">New date</Label>
            <Input
              id="admin-change-date"
              type="date"
              value={newDate}
              onChange={(event) => setNewDate(event.target.value)}
              className="w-44"
            />
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="admin-change-note">Note (required)</Label>
        <Textarea
          id="admin-change-note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save change"}
        </Button>
      </div>
    </form>
  );
}

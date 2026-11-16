"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resetOldPhotos } from "../actions";

type Counts = { total: number; kept: number; removed: number };

/**
 * Admin: clear out old newsletter photos. First it counts, then it asks for
 * the word REMOVE, because deleted photos cannot be brought back.
 */
export function PhotoReset() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [confirm, setConfirm] = useState("");
  const [isPending, startTransition] = useTransition();

  function check() {
    startTransition(async () => {
      const result = await resetOldPhotos({ apply: false });
      if (!result.ok) toast.error(result.error);
      else setCounts(result.data);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await resetOldPhotos({ apply: true, confirm });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${result.data.removed} old photos removed; ${result.data.kept} kept.`);
      setCounts(null);
      setConfirm("");
    });
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted-foreground">
        Removes every unit&apos;s old photos and keeps only its latest ones: the photos ticked for
        its newsletter now, and the photos on the last newsletter recorded as sent. Removed photos
        cannot be brought back.
      </p>
      {counts === null ? (
        <div>
          <Button variant="outline" onClick={check} disabled={isPending}>
            {isPending ? "Counting…" : "Check what would be removed"}
          </Button>
        </div>
      ) : counts.removed === 0 ? (
        <p>
          Nothing to remove: all {counts.total.toLocaleString("en-GB")} photos are the latest ones.
        </p>
      ) : (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/40 p-3">
          <p>
            <span className="font-medium">{counts.removed.toLocaleString("en-GB")}</span> old photos
            would be removed and{" "}
            <span className="font-medium">{counts.kept.toLocaleString("en-GB")}</span> kept, of{" "}
            {counts.total.toLocaleString("en-GB")}.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Type REMOVE to confirm"
              placeholder="Type REMOVE to confirm"
              className="w-56"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
            <Button
              variant="destructive"
              onClick={remove}
              disabled={isPending || confirm.trim() !== "REMOVE"}
            >
              {isPending ? "Removing…" : `Remove ${counts.removed} old photos`}
            </Button>
            <Button variant="outline" onClick={() => setCounts(null)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

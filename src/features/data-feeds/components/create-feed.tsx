"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createFeedKey } from "../actions";

type Table = { path: string; label: string; finance: boolean };

/**
 * Create a link for a team. The links are shown once, right here, to copy
 * into an email to that team; the tool keeps only a fingerprint of the key.
 */
export function CreateFeed({ tables }: { tables: readonly Table[] }) {
  const [label, setLabel] = useState("");
  const [includeFinance, setIncludeFinance] = useState(false);
  const [made, setMade] = useState<{ label: string; key: string; finance: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const links = made
    ? tables
        .filter((t) => !t.finance || made.finance)
        .map((t) => ({ ...t, url: `${origin}/api/feeds/${t.path}.csv?key=${made.key}` }))
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="feed-label">Team or use</Label>
          <Input
            id="feed-label"
            placeholder="e.g. Finance dashboard"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-64"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeFinance}
            onChange={(e) => setIncludeFinance(e.target.checked)}
          />
          Include finance figures (monthly revenue, deferred, COGS)
        </label>
        <Button
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await createFeedKey({ label, includeFinance });
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              setMade({ label, key: result.data.key, finance: includeFinance });
              setLabel("");
              setIncludeFinance(false);
            })
          }
        >
          {isPending ? "Creating…" : "Create link"}
        </Button>
      </div>

      {made ? (
        <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950">
          <p className="font-medium">
            Links for {made.label}. Copy them now: they are not shown again.
          </p>
          <p className="text-muted-foreground text-xs">
            Anyone with these links can read these tables. Send them only to that team; revoke the
            link below when they no longer need it.
          </p>
          <ul className="space-y-2">
            {links.map((l) => (
              <li key={l.path} className="flex flex-col gap-1">
                <span className="font-medium">{l.label}</span>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={l.url}
                    className="font-mono text-xs"
                    onFocus={(e) => e.target.select()}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(l.url);
                      toast.success(`${l.label} link copied.`);
                    }}
                  >
                    Copy
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(
                links.map((l) => `${l.label}: ${l.url}`).join("\n"),
              );
              toast.success("All links copied.");
            }}
          >
            Copy all
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMade(null)}>
            Done
          </Button>
        </div>
      ) : null}
    </div>
  );
}

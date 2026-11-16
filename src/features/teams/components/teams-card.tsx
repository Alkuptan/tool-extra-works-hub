"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteTeam, saveMainCc, saveTeam } from "../actions";
import type { Team } from "../queries";
import { splitEmails } from "../schema";

type Row = { id?: string; name: string; leaderName: string; leaderEmail: string };

/**
 * Who is copied on the emails the tool prepares (welcome, handover,
 * newsletter): the leader of the PM's team, and one list copied on everything.
 */
export function TeamsCard({
  teams,
  mainCc,
  members,
}: {
  teams: Team[];
  mainCc: string[];
  /** PMs per team name, to show who a leader is copied for. */
  members: Record<string, string[]>;
}) {
  const [rows, setRows] = useState<Row[]>(
    teams.map((t) => ({
      id: t.id,
      name: t.name,
      leaderName: t.leaderName ?? "",
      leaderEmail: t.leaderEmail ?? "",
    })),
  );
  const [cc, setCc] = useState(mainCc.join("\n"));
  const [pending, startTransition] = useTransition();
  const set = (index: number, field: keyof Row, value: string) =>
    setRows((list) => list.map((r, i) => (i === index ? { ...r, [field]: value } : r)));

  function save(row: Row) {
    startTransition(async () => {
      const result = await saveTeam(row);
      if (!result.ok) toast.error(result.error);
      else toast.success(`${row.name} saved.`);
    });
  }

  function remove(row: Row, index: number) {
    if (!row.id) {
      setRows((list) => list.filter((_, i) => i !== index));
      return;
    }
    startTransition(async () => {
      const result = await deleteTeam({ id: row.id });
      if (!result.ok) toast.error(result.error);
      else {
        setRows((list) => list.filter((_, i) => i !== index));
        toast.success(`${row.name} removed.`);
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="hidden grid-cols-[10rem_12rem_1fr_auto] gap-2 text-xs text-muted-foreground md:grid">
          <span>Team</span>
          <span>Team leader</span>
          <span>Leader&apos;s email (copied on the team&apos;s emails)</span>
          <span />
        </div>
        {rows.map((row, index) => (
          <div key={row.id ?? `new-${index}`} className="flex flex-col gap-1">
            <div className="grid gap-2 md:grid-cols-[10rem_12rem_1fr_auto]">
              <Input
                aria-label="Team name"
                placeholder="Team name"
                value={row.name}
                onChange={(event) => set(index, "name", event.target.value)}
              />
              <Input
                aria-label={`Leader of ${row.name || "the team"}`}
                placeholder="Leader's name"
                value={row.leaderName}
                onChange={(event) => set(index, "leaderName", event.target.value)}
              />
              <Input
                aria-label={`Leader's email for ${row.name || "the team"}`}
                type="email"
                placeholder="leader@…"
                value={row.leaderEmail}
                onChange={(event) => set(index, "leaderEmail", event.target.value)}
              />
              <span className="flex gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending || !row.name.trim()}
                  onClick={() => save(row)}
                >
                  Save
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${row.name || "this team"}`}
                  disabled={pending}
                  onClick={() => remove(row, index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {(members[row.name] ?? []).length > 0
                ? `PMs: ${(members[row.name] ?? []).join(", ")}`
                : "No PM is in this team yet — set the team on the PM below."}
            </p>
          </div>
        ))}
        <div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setRows((list) => [...list, { name: "", leaderName: "", leaderEmail: "" }])
            }
          >
            Add a team
          </Button>
        </div>
      </div>

      <div className="flex max-w-xl flex-col gap-2">
        <Label htmlFor="main-cc">Copied on every email (one address per line)</Label>
        <Textarea
          id="main-cc"
          rows={4}
          value={cc}
          onChange={(event) => setCc(event.target.value)}
        />
        <div>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await saveMainCc({ emails: splitEmails(cc) });
                if (!result.ok) toast.error(result.error);
                else toast.success("Saved. Every email the tool prepares copies these.");
              })
            }
          >
            Save the list
          </Button>
        </div>
      </div>
    </div>
  );
}

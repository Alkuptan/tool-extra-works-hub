"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { SortBody } from "@/components/sort-body";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { setZoneTeam } from "../actions";
import type { Team, ZoneRow } from "../queries";

const NO_TEAM = "";

/**
 * A team for each zone (plan 049). A case with no PM in a zone belongs to the
 * zone's team: its leader sees it and gives it to a PM. A zone with no team
 * stays with the admin. Choosing saves at once.
 */
export function ZonesCard({ zones, teams }: { zones: ZoneRow[]; teams: Team[] }) {
  const [chosen, setChosen] = useState<Record<string, string>>(
    Object.fromEntries(zones.map((z) => [z.key, z.teamId ?? NO_TEAM])),
  );
  const [pending, startTransition] = useTransition();

  function choose(zone: ZoneRow, teamId: string) {
    const before = chosen[zone.key] ?? NO_TEAM;
    setChosen((all) => ({ ...all, [zone.key]: teamId }));
    startTransition(async () => {
      const result = await setZoneTeam({ zoneName: zone.name, teamId: teamId || null });
      if (!result.ok) {
        setChosen((all) => ({ ...all, [zone.key]: before }));
        toast.error(result.error);
        return;
      }
      const team = teams.find((t) => t.id === teamId)?.name;
      toast.success(team ? `${zone.name}: ${team}.` : `${zone.name}: no team.`);
    });
  }

  if (teams.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a team above first.</p>;
  }
  if (zones.length === 0) {
    return <p className="text-sm text-muted-foreground">No case names a zone yet.</p>;
  }
  return (
    <div className="max-h-[28rem] overflow-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Zone</TableHead>
            <TableHead className="text-right">Open cases</TableHead>
            <TableHead className="text-right">All cases</TableHead>
            <TableHead>Team</TableHead>
          </TableRow>
        </TableHeader>
        <SortBody>
          {zones.map((zone) => {
            const value = chosen[zone.key] ?? NO_TEAM;
            return (
              <TableRow key={zone.key}>
                <TableCell className="font-medium">{zone.name}</TableCell>
                <TableCell className="text-right tabular-nums">{zone.openCases}</TableCell>
                <TableCell className="text-right tabular-nums">{zone.allCases}</TableCell>
                <TableCell
                  data-sort={teams.find((t) => t.id === value)?.name ?? ""}
                  className="w-56"
                >
                  <NativeSelect
                    aria-label={`Team for ${zone.name}`}
                    value={value}
                    disabled={pending}
                    onChange={(event) => choose(zone, event.target.value)}
                  >
                    <option value={NO_TEAM}>No team (admin assigns)</option>
                    {teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
              </TableRow>
            );
          })}
        </SortBody>
      </Table>
    </div>
  );
}

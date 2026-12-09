import { describe, expect, it } from "vitest";
import { unassignedLabel, zoneKey, zoneTeamName } from "@/features/teams/zones";
import { setZoneTeamSchema } from "@/features/teams/schema";

describe("zones", () => {
  it("one zone however it is written", () => {
    expect(zoneKey("  North   Bay ")).toBe("north bay");
    expect(zoneKey("NORTH BAY")).toBe("north bay");
    expect(zoneKey("   ")).toBeNull();
    expect(zoneKey(null)).toBeNull();
  });

  const teams = { "north bay": "Team 1", "tuban 1": "Team 2" };
  it("the team of a case with no PM: by zone, then by sector", () => {
    expect(zoneTeamName(teams, "North Bay", "Tuban 1")).toBe("Team 1");
    expect(zoneTeamName(teams, null, " tuban  1")).toBe("Team 2");
    expect(zoneTeamName(teams, "Elsewhere", "Tuban 1")).toBe("Team 2");
    expect(zoneTeamName(teams, "Elsewhere", null)).toBeNull();
  });

  it("what the PM column says", () => {
    expect(unassignedLabel("Team 1")).toBe("Unassigned · Team 1");
    expect(unassignedLabel(null)).toBe("Unassigned");
  });

  it("setting a zone's team needs the zone; no team clears it", () => {
    expect(setZoneTeamSchema.safeParse({ zoneName: " ", teamId: null }).success).toBe(false);
    expect(setZoneTeamSchema.safeParse({ zoneName: "North Bay", teamId: null }).success).toBe(true);
    expect(setZoneTeamSchema.safeParse({ zoneName: "North Bay", teamId: "x" }).success).toBe(false);
  });
});

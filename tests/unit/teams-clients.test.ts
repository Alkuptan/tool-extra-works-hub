import { describe, expect, it } from "vitest";
import { ccFor, splitPmNames, type CcContext } from "@/features/teams/cc";
import { saveMainCcSchema, saveTeamSchema, splitEmails } from "@/features/teams/schema";
import { badEmails, compareTemplate, readTemplate, tidyEmails } from "@/features/units/clients";
import { setUnitClientsSchema } from "@/features/units/schema";
import { resetPhotosSchema } from "@/features/newsletter-photos/schema";

const context: CcContext = {
  mainCc: ["pmo@x.test", "head@x.test"],
  teams: [
    { name: "Team 1", leaderEmail: "lead1@x.test" },
    { name: "Team 2", leaderEmail: "lead2@x.test" },
    { name: "RE", leaderEmail: null },
  ],
  pms: [
    { name: "Nouran", team: "Team 1", workEmail: "nouran@x.test" },
    { name: "Clara", team: "Team 1", workEmail: "clara@x.test" },
    { name: "Leader One", team: "Team 1", workEmail: "LEAD1@x.test" },
    { name: "Atya", team: "Team 2", workEmail: "atya@x.test" },
    { name: "Adham", team: "RE", workEmail: "adham@x.test" },
  ],
};

describe("who is copied on an email", () => {
  it("the PM's team leader and the list copied on everything", () => {
    expect(ccFor("Nouran", context).cc).toEqual(["lead1@x.test", "pmo@x.test", "head@x.test"]);
  });
  it("team mates are not copied on each other's emails", () => {
    const cc = ccFor("Nouran", context).cc;
    expect(cc).not.toContain("clara@x.test");
    expect(cc).not.toContain("nouran@x.test");
  });
  it("a leader is not copied on their own email", () => {
    expect(ccFor("Leader One", context).cc).toEqual(["pmo@x.test", "head@x.test"]);
  });
  it("the PM is copied when someone else prepares the email, not when they send their own", () => {
    // the admin prepares it: the PM first, then the leader, then the list
    expect(ccFor("Nouran", context, "admin@x.test").cc).toEqual([
      "nouran@x.test",
      "lead1@x.test",
      "pmo@x.test",
      "head@x.test",
    ]);
    // the PM prepares their own: they are the sender
    expect(ccFor("Nouran", context, "Nouran@X.test").cc).toEqual([
      "lead1@x.test",
      "pmo@x.test",
      "head@x.test",
    ]);
    // a shared case prepared by one of its PMs copies the other
    expect(ccFor("Nouran / Atya", context, "nouran@x.test").pms).toEqual(["atya@x.test"]);
    // nobody is listed twice
    const cc = ccFor("Leader One", context, "admin@x.test").cc;
    expect(cc.filter((a) => a.toLowerCase() === "lead1@x.test")).toHaveLength(1);
  });
  it("a shared case copies both leaders, once each", () => {
    expect(splitPmNames("Nouran / Atya")).toEqual(["Nouran", "Atya"]);
    expect(ccFor("Nouran / Atya", context).leaders).toEqual(["lead1@x.test", "lead2@x.test"]);
    expect(ccFor("Nouran / Clara", context).leaders).toEqual(["lead1@x.test"]);
  });
  it("a team with no leader, or no PM, still copies the main list and says so", () => {
    expect(ccFor("Adham", context)).toMatchObject({
      cc: ["pmo@x.test", "head@x.test"],
      leaderMissing: true,
    });
    expect(ccFor(null, context)).toMatchObject({ leaders: [], leaderMissing: false });
  });
  it("teams and the main list take real addresses only", () => {
    expect(saveTeamSchema.safeParse({ name: "Team 4", leaderEmail: "" }).success).toBe(true);
    expect(saveTeamSchema.safeParse({ name: "Team 4", leaderEmail: "nope" }).success).toBe(false);
    expect(saveTeamSchema.safeParse({ name: " " }).success).toBe(false);
    expect(splitEmails("a@x.test\n b@x.test; c@x.test")).toEqual([
      "a@x.test",
      "b@x.test",
      "c@x.test",
    ]);
    expect(saveMainCcSchema.safeParse({ emails: ["a@x.test"] }).success).toBe(true);
    expect(saveMainCcSchema.safeParse({ emails: ["a@x"] }).success).toBe(false);
  });
});

describe("the unit client template", () => {
  const current = [
    { unitCode: "CY-1", clientName: "IGOUNA ONE", clientEmails: "", own: false },
    { unitCode: "CY-2", clientName: "Mr. Two", clientEmails: "two@c.test", own: true },
  ];
  it("tidies and checks email lists", () => {
    expect(tidyEmails(" a@c.test ;b@c.test,, ")).toBe("a@c.test; b@c.test");
    expect(badEmails("a@c.test; nope; b@c")).toEqual(["nope", "b@c"]);
  });
  it("reads rows by heading, whatever the column order, and needs the headings", () => {
    const read = readTemplate([
      ["Client emails", "Unit", "Client name"],
      ["one@c.test", "CY-1", "Mr. One"],
      ["", "", "ignored: no unit"],
    ]);
    expect(read.rows).toEqual([
      { unitCode: "CY-1", clientName: "Mr. One", clientEmails: "one@c.test" },
    ]);
    expect(readTemplate([["Unit", "Name"]]).problem).toContain("headings");
  });
  it("changes only the rows that differ, and lists what it cannot use", () => {
    const result = compareTemplate(current, [
      { unitCode: "cy-1", clientName: "Mr. One", clientEmails: "one@c.test" },
      { unitCode: "CY-2", clientName: "Mr. Two", clientEmails: "two@c.test" },
      { unitCode: "CY-9", clientName: "Nobody", clientEmails: "" },
      { unitCode: "CY-2", clientName: "duplicate row", clientEmails: "" },
    ]);
    expect(result.changes).toEqual([
      {
        unitCode: "CY-1",
        clientName: "Mr. One",
        clientEmails: "one@c.test",
        was: { clientName: "IGOUNA ONE", clientEmails: "" },
      },
    ]);
    expect(result.unknown).toEqual(["CY-9"]);
    expect(
      compareTemplate(current, [{ unitCode: "CY-1", clientName: "X", clientEmails: "bad" }])
        .invalid,
    ).toEqual([{ unitCode: "CY-1", emails: ["bad"] }]);
  });
  it("an upload needs rows and a note", () => {
    const rows = [{ unitCode: "CY-1", clientName: "Mr. One", clientEmails: "" }];
    expect(setUnitClientsSchema.safeParse({ rows, note: "From CR" }).success).toBe(true);
    expect(setUnitClientsSchema.safeParse({ rows: [], note: "From CR" }).success).toBe(false);
    expect(setUnitClientsSchema.safeParse({ rows, note: "" }).success).toBe(false);
  });
});

describe("resetting the newsletter photos", () => {
  it("counts freely, but removing needs the word typed", () => {
    expect(resetPhotosSchema.safeParse({ apply: false }).success).toBe(true);
    expect(resetPhotosSchema.safeParse({ apply: true }).success).toBe(false);
    expect(resetPhotosSchema.safeParse({ apply: true, confirm: "remove" }).success).toBe(false);
    expect(resetPhotosSchema.safeParse({ apply: true, confirm: "REMOVE" }).success).toBe(true);
  });
});

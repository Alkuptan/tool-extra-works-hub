import { describe, expect, it } from "vitest";
import { ageText, drawnAt, notingFetch, screenKey } from "@/lib/screen-age";

const answer = (status = 200) => new Response("x", { status });

describe("how old a screen is", () => {
  it("says nothing under a minute, then minutes, hours and days", () => {
    expect(ageText(0)).toBeNull();
    expect(ageText(59_000)).toBeNull();
    expect(ageText(60_000)).toBe("1 minute ago");
    expect(ageText(179_000)).toBe("2 minutes ago");
    expect(ageText(60 * 60_000)).toBe("1 hour ago");
    expect(ageText(5 * 60 * 60_000)).toBe("5 hours ago");
    expect(ageText(49 * 60 * 60_000)).toBe("2 days ago");
    expect(ageText(Number.NaN)).toBeNull();
  });

  it("names a screen by its path and filters, without Next's marker", () => {
    expect(screenKey("/cases?status=open&_rsc=abc")).toBe("/cases?status=open");
    expect(screenKey("https://tool.example/cases?_rsc=1")).toBe("/cases");
    expect(screenKey("/help")).toBe("/help");
  });

  it("notes a screen when its data arrives", async () => {
    const fetchIt = notingFetch(
      async () => answer(),
      () => "/elsewhere",
      () => 1000,
    );
    await fetchIt("/cases/a1?_rsc=zz", { headers: { RSC: "1" } });
    expect(drawnAt("/cases/a1")).toBe(1000);
    expect(drawnAt("/elsewhere")).toBeUndefined();
  });

  it("notes the open screen after a save, which draws it again", async () => {
    const fetchIt = notingFetch(
      async () => answer(),
      () => "/cases/b2?tab=history",
      () => 2000,
    );
    await fetchIt("/cases/b2", { method: "POST", headers: { "Next-Action": "abc" } });
    expect(drawnAt("/cases/b2?tab=history")).toBe(2000);
  });

  it("leaves a refused screen, a look-ahead and other requests unnoted", async () => {
    const refused = notingFetch(
      async () => answer(503),
      () => "/x",
      () => 3000,
    );
    await refused("/targets", { headers: { rsc: "1" } });
    expect(drawnAt("/targets")).toBeUndefined();
    const fine = notingFetch(
      async () => answer(),
      () => "/x",
      () => 3000,
    );
    await fine("/emails", { headers: { rsc: "1", "next-router-prefetch": "1" } });
    await fine("/api/something");
    expect(drawnAt("/emails")).toBeUndefined();
    expect(drawnAt("/x")).toBeUndefined();
  });
});

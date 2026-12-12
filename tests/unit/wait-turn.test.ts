import { describe, expect, it, vi } from "vitest";
import { TURN_WAITS, isScreenRead, waitingFetch } from "@/lib/wait-turn";

const refused = () => new Response("error code: 1102", { status: 503 });
const fine = () => new Response("ok", { status: 200 });
const screen: RequestInit = { headers: { rsc: "1" } };
const noWait = async () => true;

describe("isScreenRead", () => {
  it("is a read of a screen's data, never a save or another request", () => {
    expect(isScreenRead("/cases", screen)).toBe(true);
    expect(isScreenRead("/cases", { headers: new Headers({ RSC: "1" }) })).toBe(true);
    expect(isScreenRead("/cases", { headers: [["Rsc", "1"]] })).toBe(true);
    expect(isScreenRead("/cases", { method: "POST", headers: { rsc: "1" } })).toBe(false);
    expect(isScreenRead("/cases")).toBe(false);
    expect(isScreenRead("https://example.test/file.xlsx", {})).toBe(false);
  });
});

describe("waitingFetch", () => {
  it("asks again after a refusal and hands over the screen when it comes", async () => {
    const plain = vi.fn().mockResolvedValueOnce(refused()).mockResolvedValueOnce(refused());
    plain.mockResolvedValue(fine());
    const told: boolean[] = [];
    const pauses: number[] = [];
    const fetcher = waitingFetch(
      plain,
      (waiting) => told.push(waiting),
      async (ms) => (pauses.push(ms), true),
      () => 0.5,
    );
    const response = await fetcher("/cases", screen);
    expect(response.status).toBe(200);
    expect(plain).toHaveBeenCalledTimes(3);
    // the notice shows once and is taken away once
    expect(told).toEqual([true, false]);
    expect(pauses).toEqual([(TURN_WAITS[0]! + 2) * 1000, (TURN_WAITS[1]! + 2) * 1000]);
  });

  it("gives the refusal back after the last try", async () => {
    const plain = vi.fn().mockImplementation(async () => refused());
    const fetcher = waitingFetch(plain, () => {}, noWait);
    expect((await fetcher("/cases", screen)).status).toBe(503);
    expect(plain).toHaveBeenCalledTimes(TURN_WAITS.length + 1);
  });

  it("never repeats a save, and leaves other answers alone", async () => {
    const plain = vi.fn().mockImplementation(async () => refused());
    const tell = vi.fn();
    const fetcher = waitingFetch(plain, tell, noWait);
    await fetcher("/cases", { method: "POST", headers: { rsc: "1", "next-action": "x" } });
    expect(plain).toHaveBeenCalledTimes(1);
    const other = vi.fn().mockResolvedValue(new Response("gone", { status: 404 }));
    expect((await waitingFetch(other, tell, noWait)("/cases", screen)).status).toBe(404);
    expect(other).toHaveBeenCalledTimes(1);
    expect(tell).not.toHaveBeenCalled();
  });

  it("stops when the person has moved on", async () => {
    const plain = vi.fn().mockImplementation(async () => refused());
    const told: boolean[] = [];
    const fetcher = waitingFetch(
      plain,
      (w) => told.push(w),
      async () => false,
    );
    expect((await fetcher("/cases", screen)).status).toBe(503);
    expect(plain).toHaveBeenCalledTimes(1);
    expect(told).toEqual([true, false]);
  });
});

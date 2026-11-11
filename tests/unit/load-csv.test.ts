import { describe, expect, it, vi } from "vitest";

// The script reads its env at import time; give it placeholders so the import
// does not exit. Nothing is contacted: main() runs only when executed directly.
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
vi.stubEnv("SUPABASE_SECRET_KEY", "test");

const { parseCsv } = await import("../../scripts/load-initial-data");

describe("parseCsv", () => {
  it("reads quoted fields with commas, doubled quotes and line breaks", () => {
    const text =
      "﻿case_ref,client,notes\r\n" +
      'GS-1,"Ibrahim, Gasser",ok\r\n' +
      'GS-2,"He said ""soon""","line one\nline two"\r\n';
    expect(parseCsv(text)).toEqual([
      { case_ref: "GS-1", client: "Ibrahim, Gasser", notes: "ok" },
      { case_ref: "GS-2", client: 'He said "soon"', notes: "line one\nline two" },
    ]);
  });
  it("keeps blanks as empty strings and skips empty lines", () => {
    expect(parseCsv("a,b,c\n1,,3\n\n")).toEqual([{ a: "1", b: "", c: "3" }]);
  });
});

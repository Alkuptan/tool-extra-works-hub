import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every `loading.tsx` under a folder. */
function loadingFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return loadingFiles(path);
    return name === "loading.tsx" ? [path] : [];
  });
}

describe("the signed-in screens", () => {
  it("have no loading.tsx: with one, a screen is often not drawn again after a save (DECISIONS 0071)", () => {
    expect(loadingFiles(join(process.cwd(), "src/app/(app)"))).toEqual([]);
  });
});

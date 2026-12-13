import { existsSync, readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * The LOCAL database's values, read from `.env.local` and handed to the tool
 * the tests start. Given this way they win over anything else on the machine:
 * a built tool would otherwise read `.env.production.local` (the cloud
 * project), and a cloud session carries the cloud keys in its environment.
 * The tests write, so they refuse any database that is not on this machine.
 */
function localEnv(): Record<string, string> {
  if (process.env.E2E_BASE_URL || !existsSync(".env.local")) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) values[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  const url = values.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error(
      "The screen tests write test data: .env.local must point at the LOCAL database (127.0.0.1).",
    );
  }
  return values;
}

/**
 * E2E smoke tests. By default they build the tool and start it, as it runs
 * when deployed (plan 061): the developer mode compiles each screen the first
 * time it is opened, which made tests miss by seconds, and it does not show
 * the "screen not drawn again after a save" fault (DECISIONS 0071).
 *   pnpm e2e
 * They need the LOCAL database with the seeded dev users (`pnpm db:reset`),
 * and create their own cases as they go (units named E2E-…), so they also
 * pass on a database that already holds data.
 * Or against a deployed URL:
 *   E2E_BASE_URL=https://<tool>.workers.dev pnpm e2e
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  // The dev server compiles a page the first time it is opened, which is slow
  // on a cold CI runner.
  timeout: process.env.CI ? 60_000 : 30_000,
  reporter: process.env.CI ? "github" : "list",
  // a screen drawn again after a save has ten seconds to show, not five
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // A machine with its own Chromium (a cloud session, say) points at it;
        // everywhere else Playwright uses the browser it installed.
        ...(process.env.PW_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } }
          : {}),
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // Dedicated port + never reuse: on dev machines port 3000 often hosts
        // a DIFFERENT app's dev server, and silently testing against it
        // produces baffling failures. If 3100 is somehow taken, Playwright
        // fails loudly instead of testing the wrong app.
        command: "pnpm build && pnpm exec next start --port 3100",
        url: "http://localhost:3100",
        reuseExistingServer: false,
        // the build takes a minute or two
        timeout: 420_000,
        env: localEnv(),
      },
});

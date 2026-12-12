import type { NextConfig } from "next";

// Libraries used only in the browser (on a click: export, import, download).
// On the server they resolve to a stub, so the Worker package stays under the
// free plan's 3 MiB limit (DECISIONS 0029). The browser gets the real thing.
const BROWSER_ONLY = ["xlsx", "jspdf", "pptxgenjs", "modern-screenshot", "fflate", "html2canvas"];
const stub = "./src/lib/browser-only.ts";

const nextConfig: NextConfig = {
  // A screen opened in the last 3 minutes comes back at once from the
  // browser instead of being asked for again (DECISIONS 0058, 0072: every
  // screen not asked for leaves room on the free hosting plan). A save in the
  // tool clears it (revalidatePath), so one's own change always shows.
  experimental: { staleTimes: { dynamic: 180 } },
  turbopack: {
    resolveAlias: Object.fromEntries(
      BROWSER_ONLY.map((name) => [name, { browser: name, default: stub }]),
    ),
  },
};

export default nextConfig;

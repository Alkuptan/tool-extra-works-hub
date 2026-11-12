/**
 * A data feed link for other teams' Excel (Power Query) and Power BI
 * (docs/SPEC.md → thing 19, DECISIONS 0033).
 *
 *   /api/feeds/cases.csv?key=…
 *
 * No sign-in: the key in the link is the permission. The database checks it
 * and returns the table as plain CSV (migration 0022), which is streamed on
 * unchanged: unpacking it here cost far more processing than the free plan
 * allows per request. Cases come in parts of 1,000 (migration 0021).
 */
import { log } from "@/lib/log";

const TABLES: Record<string, string> = {
  cases: "cases",
  "pm-targets": "pm_targets",
  "contractor-targets": "contractor_targets",
  units: "units",
  "monthly-figures": "monthly_figures",
  "product-counts": "product_counts",
};

const encoder = new TextEncoder();

/** Hand each chunk of a response on as it arrives. */
async function pipe(body: ReadableStream<Uint8Array>, each: (chunk: Uint8Array) => void) {
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    each(value);
  }
}

/** Ask the database for one piece of CSV, untouched. */
function rpc(fn: string, body: Record<string, unknown>): Promise<Response> {
  return fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      "Content-Type": "application/json",
      Accept: "text/csv",
    },
    body: JSON.stringify(body),
  });
}

/** Not found (wrong key, revoked, unknown table) vs a failure worth retrying. */
async function failure(res: Response, table: string): Promise<Response> {
  const text = await res.text();
  if (text.includes('"P0002"')) {
    return new Response("Unknown table or link, or the link was revoked.", { status: 404 });
  }
  log.error("data feed failed", new Error(text.slice(0, 300)), { table, status: res.status });
  return new Response("The data could not be read just now. Try again in a minute.", {
    status: 503,
  });
}

const HEADERS = (table: string) => ({
  "Content-Type": "text/csv; charset=utf-8",
  "Content-Disposition": `inline; filename="${table}.csv"`,
  "Cache-Control": "no-store",
});

export async function GET(request: Request, { params }: { params: Promise<{ table: string }> }) {
  const { table: raw } = await params;
  const table = raw.replace(/\.csv$/i, "").toLowerCase();
  const name = TABLES[table];
  const key =
    new URL(request.url).searchParams.get("key") ?? request.headers.get("x-feed-key") ?? "";
  if (!name || key.length < 32 || key.length > 128) {
    return new Response("Unknown table or link.", { status: 404 });
  }

  const first =
    name === "cases"
      ? await rpc("feed_cases_part_raw", { p_key: key, p_part: 0 })
      : await rpc("feed_csv_raw", { p_key: key, p_table: name });
  if (!first.ok || !first.body) return failure(first, name);

  // The byte-order mark makes Excel read the CSV as UTF-8; then the pieces,
  // passed through as they arrive.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(String.fromCharCode(0xfeff)));
        await pipe(first.body!, (chunk) => controller.enqueue(chunk));
        if (name === "cases") {
          for (let part = 1; part <= 100; part++) {
            const next = await rpc("feed_cases_part_raw", { p_key: key, p_part: part });
            if (!next.ok || !next.body) throw new Error(`cases part ${part}: ${next.status}`);
            let empty = true;
            await pipe(next.body, (chunk) => {
              if (chunk.byteLength === 0) return;
              if (empty) controller.enqueue(encoder.encode("\n"));
              empty = false;
              controller.enqueue(chunk);
            });
            if (empty) break;
          }
        }
        controller.close();
      } catch (err) {
        log.error("data feed stream failed", err, { table: name });
        controller.error(err);
      }
    },
  });
  return new Response(stream, { headers: HEADERS(table) });
}

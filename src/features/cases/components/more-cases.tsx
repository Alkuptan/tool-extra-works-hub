"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { moreCases } from "../actions";
import type { CaseListRow, MonthProgress } from "../queries";
import { LIST_MOST, LIST_STEP } from "../schema";
import { CaseRow, type CaseRowTarget, type CaseRowView } from "./case-row";

type Added = { c: CaseListRow; target?: CaseRowTarget; gained?: MonthProgress };

type Growth = {
  added: Added[];
  /** Rows on screen: the page's own and the ones added since. */
  shown: number;
  total: number;
  more: boolean;
  busy: boolean;
  failed: boolean;
  grow: () => void;
};

const GrowthContext = createContext<Growth | null>(null);

function useGrowth(): Growth {
  const growth = useContext(GrowthContext);
  if (!growth) throw new Error("Used outside CasesGrowth");
  return growth;
}

/** How many rows the address asks for (`show`), so a return to the list finds its length. */
function askedInAddress(): number {
  const asked = Number.parseInt(new URLSearchParams(window.location.search).get("show") ?? "", 10);
  return Number.isFinite(asked) ? Math.min(LIST_MOST, asked) : 0;
}

/**
 * Around the cases list: it grows as the person reads down, and each step
 * asks the server for the next rows only and puts them under the ones on
 * screen (plan 048). Before, a step read the whole longer list again.
 *
 * The address keeps the length (`show`), written without asking the server:
 * after a save, a reload or a return from a case the page itself comes back
 * that long, and the added rows are dropped (they are in the page's own rows
 * then). Dropped in place, not by a new `key`: a new key drew the whole list
 * again from nothing and the person was back at its top after every refresh.
 * The page still gives a new `key` when the filters or the sort change: that
 * is another list, and it starts at the top.
 */
export function CasesGrowth({
  firstIds,
  total,
  filters,
  children,
}: {
  /** The cases the page drew itself. */
  firstIds: string[];
  total: number;
  /** The list's filters and sort, as the page read them. */
  filters: Record<string, string>;
  children: React.ReactNode;
}) {
  const [added, setAdded] = useState<Added[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  // one request at a time, whatever the scroll marker and the button ask
  const asking = useRef(false);
  // the page came back another length: its own rows now hold the added ones
  const [drawnWith, setDrawnWith] = useState(firstIds.length);
  if (drawnWith !== firstIds.length) {
    setDrawnWith(firstIds.length);
    setAdded([]);
    setEnded(false);
    setFailed(false);
  }
  // the page's rows as they stand when an answer arrives, not when it was asked
  const pageIds = useRef(firstIds);
  useEffect(() => {
    pageIds.current = firstIds;
  }, [firstIds]);
  const shown = firstIds.length + added.length;
  const more = !ended && shown < total && shown < LIST_MOST;

  const load = useCallback(
    async (offset: number, size: number) => {
      if (asking.current) return;
      asking.current = true;
      setBusy(true);
      setFailed(false);
      const result = await moreCases({ ...filters, offset, size });
      asking.current = false;
      setBusy(false);
      if (!result.ok) {
        setFailed(true);
        return;
      }
      const { rows, progress, targets } = result.data;
      // fewer than asked: the list ended (cases can leave it while it is read)
      if (rows.length < size) setEnded(true);
      setAdded((before) => {
        // a case that moved down the list while it was read is not shown twice
        const have = new Set([...pageIds.current, ...before.map((a) => a.c.id!)]);
        const fresh = rows
          .filter((c) => !have.has(c.id!))
          .map((c) => ({ c, target: targets[c.id!], gained: progress[c.id!] }));
        return [...before, ...fresh];
      });
    },
    [filters],
  );

  const grow = useCallback(() => {
    if (!more) return;
    void load(shown, Math.min(LIST_STEP, LIST_MOST - shown));
  }, [load, more, shown]);

  // The address keeps the length. The address only: Next does not ask the
  // server for this.
  useEffect(() => {
    if (added.length === 0) return;
    const address = new URL(window.location.href);
    address.searchParams.set("show", String(shown));
    window.history.replaceState(null, "", address);
  }, [added.length, shown]);

  // Back from a case: the address still says how long the list was, the page
  // came back short. The missing rows are read in one go, once.
  const caughtUp = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (caughtUp.current) return;
      caughtUp.current = true;
      const missing = Math.min(askedInAddress(), total) - firstIds.length;
      if (missing > 0) void load(firstIds.length, missing);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [firstIds.length, load, total]);

  const growth = useMemo(
    () => ({ added, shown, total, more, busy, failed, grow }),
    [added, shown, total, more, busy, failed, grow],
  );
  return <GrowthContext.Provider value={growth}>{children}</GrowthContext.Provider>;
}

/** Inside the table body, after the page's own rows: the rows added since. */
export function MoreCaseRows({ view }: { view: CaseRowView }) {
  const { added } = useGrowth();
  return added.map(({ c, target, gained }) => (
    <CaseRow key={c.id} c={c} view={view} target={target} gained={gained} />
  ));
}

/** Under the list: when it scrolls into view the next rows are asked for. The button does the same by hand. */
export function GrowMarker() {
  const { more, busy, failed, grow, shown } = useGrowth();
  const mark = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = mark.current;
    // after a failure the person decides when to try again
    if (!node || !more || failed) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) grow();
      },
      { rootMargin: "200px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
    // `shown`: looked at again after each step, the marker may still be in view
  }, [more, failed, grow, shown]);

  if (!more) return null;
  return (
    <div ref={mark} className="flex flex-col items-center gap-1 py-2">
      {failed ? (
        <p className="text-sm text-destructive">
          The next rows could not be loaded: the tool is busy.
        </p>
      ) : null}
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
        disabled={busy}
        onClick={grow}
      >
        {busy ? "Loading more…" : failed ? "Try again" : "Show more"}
      </button>
    </div>
  );
}

/** "Showing 75 of 320", and why the list stops when it does. */
export function ShownCount() {
  const { shown, total } = useGrowth();
  return (
    <div className="space-y-1 pb-10">
      <p className="text-center text-sm text-muted-foreground">
        Showing {shown.toLocaleString("en-GB")} of {total.toLocaleString("en-GB")}
      </p>
      {shown < total && shown >= LIST_MOST ? (
        <p className="text-center text-sm text-muted-foreground">
          The list stops at {LIST_MOST.toLocaleString("en-GB")} rows: narrow it with the search or a
          filter to reach the rest.
        </p>
      ) : null}
    </div>
  );
}

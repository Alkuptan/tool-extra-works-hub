"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { sortRows, type SortDirection } from "@/lib/sort";

type Sorted = { column: string; direction: SortDirection; keys: string[] };
type Value<T> = (row: T) => string | number | null;

/**
 * A long list drawn a part at a time (plan 055, DECISIONS 0068): the page
 * hands over every line as plain values, the first `step` are drawn and the
 * rest as the list is scrolled, so opening the screen costs the same for 50
 * lines as for 700. A click on a heading sorts every line, drawn or not.
 *
 * As with `SortBody`: a first click sorts smallest / A first, a second flips
 * it, blanks stay at the bottom, and the order is set when the heading is
 * clicked, so a line changed afterwards stays where it is.
 *
 * Each line carries an `id`. Use: `shown` are the lines to draw, `head(name, value)` are the props of a
 * sortable heading, `footer` goes in the ScrollTable's `footer`.
 */
export function useGrowingRows<T extends { id: string }>(rows: T[], step = 50) {
  const [count, setCount] = useState(step);
  const [sorted, setSorted] = useState<Sorted | null>(null);
  const mark = useRef<HTMLDivElement>(null);

  const ordered = useMemo(() => {
    if (!sorted) return rows;
    const byId = new Map(rows.map((row) => [row.id, row]));
    const placed = sorted.keys.flatMap((key) => byId.get(key) ?? []);
    const seen = new Set(placed);
    // lines that came since the click keep their place after the sorted ones
    return [...placed, ...rows.filter((row) => !seen.has(row))];
  }, [rows, sorted]);
  const shown = ordered.slice(0, count);
  const more = ordered.length > shown.length;

  useEffect(() => {
    const node = mark.current;
    if (!node || !more) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setCount((now) => now + step);
      },
      { rootMargin: "200px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
    // `count`: looked at again after each step, the marker may still be in view
  }, [more, count, step]);

  function sortBy(name: string, value: Value<T>) {
    const direction: SortDirection =
      sorted?.column === name && sorted.direction === "asc" ? "desc" : "asc";
    setSorted({
      column: name,
      direction,
      keys: sortRows(rows, value, direction).map((row) => row.id),
    });
  }

  /** The props of a heading the list is sorted by. */
  function head(name: string, value: Value<T>, title?: string) {
    return {
      title: title ?? "Click to sort",
      "data-sortable": "",
      tabIndex: 0,
      "aria-sort":
        sorted?.column === name
          ? sorted.direction === "asc"
            ? ("ascending" as const)
            : ("descending" as const)
          : undefined,
      onClick: () => sortBy(name, value),
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        sortBy(name, value);
      },
    };
  }

  const footer = more ? (
    <div ref={mark} className="flex items-center justify-center gap-3 py-2 text-sm">
      <span className="text-muted-foreground">
        Showing {shown.length.toLocaleString("en-GB")} of {ordered.length.toLocaleString("en-GB")}
      </span>
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 text-muted-foreground hover:bg-muted"
        onClick={() => setCount((now) => now + step)}
      >
        Show more
      </button>
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 text-muted-foreground hover:bg-muted"
        onClick={() => setCount(ordered.length)}
      >
        Show all
      </button>
    </div>
  ) : null;

  return { shown, more, head, footer };
}

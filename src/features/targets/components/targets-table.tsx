"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/link";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { cn } from "@/lib/utils";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { sortRows, type SortDirection } from "@/lib/sort";
import type { ProgressTotals } from "../progress";
import type { TargetRow } from "../rows";
import { OverrideCell } from "./override-cell";
import { TargetHoldButton } from "./target-hold-button";

/** Rows drawn first, and added by each step down the list. */
const STEP = 50;

const signed = (value: number | null, digits = 1) =>
  value === null ? "—" : `${value > 0 ? "+" : ""}${formatPercent(value, digits)}`;
const tone = (value: number | null) =>
  value === null || Math.abs(value) < 0.0005
    ? undefined
    : value < 0
      ? "text-destructive"
      : "text-emerald-700";

type Column = {
  name: string;
  title?: string;
  right?: boolean;
  width: number;
  /** What the list is sorted by under this heading; a blank goes last. */
  value: (row: TargetRow) => string | number | null;
};

const COLUMNS: Column[] = [
  { name: "Case", width: 150, value: (r) => r.caseRef || null },
  { name: "PM", width: 150, value: (r) => r.pm || null },
  { name: "Contractor", width: 170, value: (r) => r.contractor || null },
  { name: "Deadline", width: 110, value: (r) => r.deadline || null },
  {
    name: "At start",
    title: "Progress at the start of the month",
    right: true,
    width: 80,
    value: (r) => r.start,
  },
  {
    name: "To add",
    title: "Progress to add this month",
    right: true,
    width: 90,
    value: (r) => r.finalPct,
  },
  {
    name: "Target",
    title: "Progress the target asks for",
    right: true,
    width: 80,
    value: (r) => r.target,
  },
  { name: "Now", title: "Progress now", right: true, width: 80, value: (r) => r.now },
  {
    name: "Difference",
    title: "Now minus target",
    right: true,
    width: 80,
    value: (r) => r.now - r.target,
  },
  {
    name: "Contractor target",
    title: "The progress the contractor's own target asks for on this case",
    right: true,
    width: 110,
    value: (r) => r.contractorTarget,
  },
  {
    name: "Contractor now",
    title: "The contractor's progress from their invoices",
    right: true,
    width: 110,
    value: (r) => r.contractorNow,
  },
  { name: "Target EGP", right: true, width: 120, value: (r) => r.targetEgp },
  {
    name: "Achieved EGP",
    title: "Value gained since the start of the month",
    right: true,
    width: 120,
    value: (r) => r.achievedEgp,
  },
  {
    name: "Difference EGP",
    title: "Achieved minus target",
    right: true,
    width: 120,
    value: (r) => r.achievedEgp - r.targetEgp,
  },
  {
    name: "Invoice EGP",
    title: "Invoice amount before VAT",
    right: true,
    width: 120,
    value: (r) => r.invoiceEgp,
  },
];
const ACTUAL: Column = { name: "Actual EGP", right: true, width: 120, value: (r) => r.actual };
const CHANGE: Column = { name: "Change", width: 190, value: (r) => r.override };

type Sorted = { column: string; direction: SortDirection; keys: string[] };

/**
 * The Targets list. The page hands over every line as plain values; the first
 * ones are drawn at once and the rest as the list is scrolled, so opening the
 * screen costs the same for 50 cases as for 700 (plan 055). The totals, the
 * cards, the filters and the download are worked out over every line by the
 * page, and a click on a heading sorts every line, drawn or not.
 *
 * As everywhere (`SortBody`): the order is set when the heading is clicked, so
 * a line changed afterwards stays where it is.
 */
export function TargetsTable({
  rows,
  sums,
  contractorSums,
  month,
  hasActuals,
  canChange,
  inView,
  emptyText,
}: {
  rows: TargetRow[];
  sums: ProgressTotals;
  contractorSums: ProgressTotals;
  month: string;
  hasActuals: boolean;
  /** The admin, while the month is not over: the Change column. */
  canChange: boolean;
  /** A filter is on: the totals say "in this view". */
  inView: boolean;
  emptyText: string;
}) {
  const [count, setCount] = useState(STEP);
  const [sorted, setSorted] = useState<Sorted | null>(null);
  const mark = useRef<HTMLDivElement>(null);
  const columns = [...COLUMNS, ...(hasActuals ? [ACTUAL] : []), ...(canChange ? [CHANGE] : [])];
  const extraCols = columns.length - COLUMNS.length;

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
        if (entries.some((entry) => entry.isIntersecting)) setCount((now) => now + STEP);
      },
      { rootMargin: "200px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
    // `count`: looked at again after each step, the marker may still be in view
  }, [more, count]);

  function sortBy(column: Column) {
    const direction: SortDirection =
      sorted?.column === column.name && sorted.direction === "asc" ? "desc" : "asc";
    setSorted({
      column: column.name,
      direction,
      keys: sortRows(rows, column.value, direction).map((row) => row.id),
    });
  }

  return (
    <ScrollTable
      minWidth={1950 + extraCols * 160}
      footer={
        more ? (
          <div ref={mark} className="flex items-center justify-center gap-3 py-2 text-sm">
            <span className="text-muted-foreground">
              Showing {shown.length.toLocaleString("en-GB")} of{" "}
              {ordered.length.toLocaleString("en-GB")}
            </span>
            <button
              type="button"
              className="rounded-md border px-3 py-1.5 text-muted-foreground hover:bg-muted"
              onClick={() => setCount((now) => now + STEP)}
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
        ) : null
      }
    >
      <colgroup>
        {columns.map((column) => (
          <col key={column.name} style={{ width: `${column.width}px` }} />
        ))}
      </colgroup>
      <TableHeader className={STICKY_HEAD}>
        <TableRow>
          {columns.map((column) => (
            <TableHead
              key={column.name}
              className={column.right ? "text-right" : undefined}
              title={column.title ?? "Click to sort"}
              data-sortable=""
              tabIndex={0}
              aria-sort={
                sorted?.column === column.name
                  ? sorted.direction === "asc"
                    ? "ascending"
                    : "descending"
                  : undefined
              }
              onClick={() => sortBy(column)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                sortBy(column);
              }}
            >
              {column.name}
            </TableHead>
          ))}
        </TableRow>
        {/* Totals of the rows in view; progress is weighted by invoice amount. */}
        <TableRow className="bg-muted/60 text-xs font-medium hover:bg-muted/60">
          <TableHead className="h-8 text-foreground" colSpan={4}>
            {sums.rows.toLocaleString("en-GB")} case{sums.rows === 1 ? "" : "s"}
            {inView ? " in this view" : ""}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatPercent(sums.start, 1)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {sums.target === null || sums.start === null
              ? "—"
              : `+${formatPercent(sums.target - sums.start, 1)}`}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatPercent(sums.target, 1)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatPercent(sums.now, 1)}
          </TableHead>
          <TableHead className={cn("h-8 text-right tabular-nums", tone(sums.diff))}>
            {signed(sums.diff)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatPercent(contractorSums.target, 1)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatPercent(contractorSums.now, 1)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatEgp(sums.targetEgp)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatEgp(sums.achievedEgp)}
          </TableHead>
          <TableHead className={cn("h-8 text-right tabular-nums", tone(sums.diffEgp))}>
            {formatEgp(sums.diffEgp)}
          </TableHead>
          <TableHead className="h-8 text-right text-foreground tabular-nums">
            {formatEgp(sums.value)}
          </TableHead>
          {extraCols > 0 ? <TableHead className="h-8" colSpan={extraCols} /> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
              {emptyText}
            </TableCell>
          </TableRow>
        ) : (
          shown.map((row) => {
            const diff = row.now - row.target;
            const diffEgp = row.achievedEgp - row.targetEgp;
            return (
              <TableRow key={row.id}>
                <TableCell className="truncate">
                  <Link href={`/cases/${row.id}`} className="font-medium hover:underline">
                    {row.caseRef}
                  </Link>
                  <div className="truncate text-xs text-muted-foreground" title={row.scope}>
                    {row.unit || "—"} · {row.scope || "—"}
                  </div>
                </TableCell>
                <TableCell className="truncate" title={row.pm === "Unassigned" ? "" : row.pm}>
                  {row.pm}
                  <div className="truncate text-xs text-muted-foreground">{row.stream || "—"}</div>
                </TableCell>
                <TableCell className="truncate" title={row.contractor}>
                  {row.contractor || "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatDate(row.deadline || null)}
                  {row.late ? <div className="text-xs text-destructive">late</div> : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(row.start)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  +{formatPercent(row.finalPct, 1)}
                  <div className="truncate text-xs text-muted-foreground" title={row.howTitle}>
                    {row.how}
                  </div>
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {formatPercent(row.target, 1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPercent(row.now, 1)}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(diff))}>
                  {signed(diff)}
                </TableCell>
                {row.contractorTarget === null || row.contractorNow === null ? (
                  <>
                    <TableCell className="text-right text-muted-foreground">—</TableCell>
                    <TableCell className="text-right text-muted-foreground">—</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="text-right tabular-nums" title={row.sideDetail}>
                      {formatPercent(row.contractorTarget, 1)}
                      {row.sideAgreements > 1 ? (
                        <div className="text-xs text-muted-foreground">
                          {row.sideAgreements} agreements
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        tone(row.contractorNow - row.contractorTarget),
                      )}
                      title={row.sideDetail}
                    >
                      {formatPercent(row.contractorNow, 1)}
                    </TableCell>
                  </>
                )}
                <TableCell className="text-right tabular-nums">
                  {formatEgp(row.targetEgp)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(row.achievedEgp)}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", tone(diffEgp))}>
                  {formatEgp(diffEgp)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatEgp(row.invoiceEgp)}
                </TableCell>
                {hasActuals ? (
                  <TableCell className="text-right tabular-nums">
                    {row.actual === null ? "—" : formatEgp(row.actual)}
                  </TableCell>
                ) : null}
                {canChange ? (
                  <TableCell>
                    {row.extra ? null : (
                      <>
                        <OverrideCell month={month} caseId={row.id} current={row.override} />
                        <TargetHoldButton caseId={row.id} held={row.held} />
                      </>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })
        )}
      </TableBody>
    </ScrollTable>
  );
}

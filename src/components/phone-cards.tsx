"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * On a phone a list is drawn as cards (`.phone-cards` in globals.css): the
 * same table, each cell under its heading. The heading comes from the cell's
 * `data-label`; a cell that carries none takes the text of its column's
 * heading here, in the browser, so a list needs no label written by hand.
 * Rows added later (a growing list, a sort) are labelled as they arrive.
 */
export function useCardLabels(frame: React.RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    const root = frame.current;
    if (!root || !on) return;
    let waiting = 0;
    const label = () => {
      waiting = 0;
      for (const table of root.querySelectorAll("table")) labelTable(table);
    };
    label();
    const observer = new MutationObserver(() => {
      if (!waiting) waiting = requestAnimationFrame(label);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (waiting) cancelAnimationFrame(waiting);
    };
  }, [frame, on]);
}

function labelTable(table: HTMLTableElement) {
  const heads = table.tHead?.rows;
  if (!heads || heads.length === 0) return;
  const names: string[] = [];
  for (const th of heads[0]!.cells) {
    const name = (th.textContent ?? "").trim();
    for (let i = 0; i < th.colSpan; i++) names.push(name);
  }
  const apply = (row: HTMLTableRowElement) => {
    let at = 0;
    for (const cell of row.cells) {
      const name = names[at];
      at += cell.colSpan;
      if (cell.colSpan !== 1 || !name) continue;
      // a label written by hand stays; one put here follows its heading
      if (cell.hasAttribute("data-label") && !cell.hasAttribute("data-auto-label")) continue;
      if (cell.getAttribute("data-label") === name) continue;
      cell.setAttribute("data-label", name);
      cell.setAttribute("data-auto-label", "");
    }
  };
  for (let i = 1; i < heads.length; i++) apply(heads[i]!);
  for (const body of table.tBodies) for (const row of body.rows) apply(row);
}

/** Wraps a plain table: cards on a phone, the table as it is on a computer. */
export function PhoneCards({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useCardLabels(frame);
  return (
    <div ref={frame} className={cn("phone-cards", className)}>
      {children}
    </div>
  );
}

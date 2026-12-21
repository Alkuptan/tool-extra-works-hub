"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useCardLabels } from "@/components/phone-cards";

/**
 * A table that scrolls inside its own frame, so a long list moves under a
 * heading row that stays put while the page itself (title, filters, buttons)
 * stays where it is. Use the plain TableHeader / TableBody / TableRow parts
 * inside it, with STICKY_HEAD on the header.
 *
 * The frame is sized to end `reserve` pixels above the bottom of the screen
 * (room for what sits under the list), and leaves space under its last row,
 * so the end of the list is never cut off or flush against the edge.
 */
export function ScrollTable({
  minWidth,
  reserve = 96,
  className,
  footer,
  cards,
  children,
}: {
  /** On a phone each row is drawn as a card, and the page scrolls, not the frame (globals.css). */
  cards?: boolean;
  /** Pixel width the columns need; the frame scrolls sideways below it. */
  minWidth?: number;
  /** Pixels kept free under the frame (pagination, a save bar). */
  reserve?: number;
  className?: string;
  /** Shown under the last row, inside the frame (a "show more" marker). */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useCardLabels(frame, Boolean(cards));

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => {
      const room = window.innerHeight - el.getBoundingClientRect().top - reserve;
      // never smaller than a handful of rows, even on a short screen
      el.style.maxHeight = `${Math.max(room, 280)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    // what sits above the list (filters wrapping, a banner) can change its top
    const observer = new ResizeObserver(fit);
    if (el.parentElement) observer.observe(el.parentElement);
    return () => {
      window.removeEventListener("resize", fit);
      observer.disconnect();
    };
  }, [reserve]);

  return (
    <div
      ref={frame}
      className={cn(
        "max-h-[60dvh] overflow-auto rounded-lg border pb-10",
        cards && "phone-cards",
        className,
      )}
    >
      <table
        className="w-full table-fixed caption-bottom text-sm"
        style={minWidth ? { minWidth: `${minWidth}px` } : undefined}
      >
        {children}
      </table>
      {footer ? <div className="sticky left-0">{footer}</div> : null}
    </div>
  );
}

/** Classes for the heading row of a ScrollTable: it stays at the top of the frame. */
export const STICKY_HEAD = "sticky top-0 z-20 bg-background shadow-[0_1px_0_var(--border)]";

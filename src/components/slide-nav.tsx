"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A row of tabs that is one sliding line on a phone (`slide-row`). The tab
 * that is open (`aria-current`) is slid into view, so it is never out of
 * sight on the right. `current` says which one is open: it moves the line.
 */
export function SlideNav({
  current,
  className,
  children,
  ...rest
}: { current: string } & React.ComponentProps<"nav">) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = row.current;
    const open = el?.querySelector<HTMLElement>("[aria-current]");
    if (!el || !open || el.scrollWidth <= el.clientWidth) return;
    // only sideways: the page itself must not jump
    const left = open.offsetLeft - (el.clientWidth - open.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(left, 0) });
  }, [current]);
  return (
    <nav ref={row} className={cn("slide-row", className)} {...rest}>
      {children}
    </nav>
  );
}

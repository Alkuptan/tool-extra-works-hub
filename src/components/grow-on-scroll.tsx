"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Put under a list: when it scrolls into view the page asks for a longer list
 * (`href` carries the larger number), so the list grows as the person reads
 * down instead of being cut into pages. The button does the same by hand.
 */
export function GrowOnScroll({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const mark = useRef<HTMLDivElement>(null);
  const [pending, start] = useTransition();
  const asked = useRef<string | null>(null);

  useEffect(() => {
    const node = mark.current;
    if (!node) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (asked.current === href) return;
        asked.current = href;
        start(() => router.replace(href, { scroll: false }));
      },
      { rootMargin: "200px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [href, router]);

  return (
    <div ref={mark} className="flex justify-center py-2">
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
        disabled={pending}
        onClick={() => start(() => router.replace(href, { scroll: false }))}
      >
        {pending ? "Loading more…" : label}
      </button>
    </div>
  );
}

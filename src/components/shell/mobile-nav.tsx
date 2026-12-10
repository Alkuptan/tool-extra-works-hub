"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useRememberedList } from "@/components/list-memory";
import { cn } from "@/lib/utils";
import { navItemsFor, type NavCounts } from "@/components/shell/nav-config";
import { NavCount } from "@/components/shell/nav-count";
import type { Enums } from "@/lib/supabase/database.types";

/** Mobile bottom tab bar — same items and role filtering as the sidebar. */
export function MobileNav({ role, counts = {} }: { role: Enums<"app_role">; counts?: NavCounts }) {
  const pathname = usePathname();
  const casesHref = useRememberedList("cases", "/cases");
  const items = navItemsFor(role, counts);

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t bg-background md:hidden">
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            // the cases list opens as it was left; from the list itself, the plain one
            href={item.href === "/cases" && pathname !== "/cases" ? casesHref : item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 py-2 text-[0.65rem] font-medium transition-colors",
              active ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-5" />
            {item.label}
            {item.countKey ? (
              <NavCount
                base={counts[item.countKey] ?? 0}
                more={counts.more?.[item.countKey]}
                variant="text"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

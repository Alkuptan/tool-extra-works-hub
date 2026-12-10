"use client";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useRememberedList } from "@/components/list-memory";
import { cn } from "@/lib/utils";
import { navItemsFor, type NavCounts } from "@/components/shell/nav-config";
import { NavCount } from "@/components/shell/nav-count";
// Type-only import from the generated types file — client components must
// never import @/lib/supabase/dal (server-only), so Role comes from here.
import type { Enums } from "@/lib/supabase/database.types";

/**
 * Desktop sidebar nav. The role prop is computed server-side in the layout —
 * client components receive the role, they never derive it.
 */
export function Nav({ role, counts = {} }: { role: Enums<"app_role">; counts?: NavCounts }) {
  const pathname = usePathname();
  const casesHref = useRememberedList("cases", "/cases");
  const items = navItemsFor(role, counts);

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        // Exact match for "/" (it prefixes everything), prefix match otherwise
        // so nested routes like /admin/users/… keep their section highlighted.
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            // the cases list opens as it was left; from the list itself, the plain one
            href={item.href === "/cases" && pathname !== "/cases" ? casesHref : item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
            {item.countKey ? (
              <NavCount
                base={counts[item.countKey] ?? 0}
                more={counts.more?.[item.countKey]}
                variant="badge"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

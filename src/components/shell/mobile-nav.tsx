"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useRememberedList } from "@/components/list-memory";
import { cn } from "@/lib/utils";
import { navItemsFor, type NavCounts, type NavItem } from "@/components/shell/nav-config";
import { NavCount } from "@/components/shell/nav-count";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Enums } from "@/lib/supabase/database.types";

/** How many entries sit on the bar itself; the rest open from "More". */
const ON_BAR = 4;

/**
 * The phone's bottom bar (plan 081): the first four entries of the person's
 * menu as tabs, and "More" for the whole menu in a sheet that slides up, with
 * rows large enough for a thumb. Same items and role filtering as the sidebar.
 * The bar keeps clear of the iPhone's home indicator (safe area).
 */
export function MobileNav({ role, counts = {} }: { role: Enums<"app_role">; counts?: NavCounts }) {
  const pathname = usePathname();
  const casesHref = useRememberedList("cases", "/cases");
  const [open, setOpen] = useState(false);
  const items = navItemsFor(role, counts);
  const bar = items.slice(0, ON_BAR);
  const rest = items.slice(ON_BAR);

  const isActive = (item: NavItem) =>
    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  // the cases list opens as it was left; from the list itself, the plain one
  const hrefOf = (item: NavItem) =>
    item.href === "/cases" && pathname !== "/cases" ? casesHref : item.href;
  const restActive = rest.some(isActive);
  const restCount = rest.reduce(
    (total, item) => total + (item.countKey ? (counts[item.countKey] ?? 0) : 0),
    0,
  );
  const tab = (active: boolean) =>
    cn(
      "relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[0.7rem] leading-tight font-medium transition-colors active:bg-muted",
      active ? "text-foreground" : "text-muted-foreground",
    );

  return (
    <nav
      aria-label="Menu"
      className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {bar.map((item) => {
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={hrefOf(item)}
            aria-current={active ? "page" : undefined}
            className={tab(active)}
          >
            {active ? (
              <span
                aria-hidden
                className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-foreground"
              />
            ) : null}
            <item.icon className="size-5" />
            <span className="max-w-full truncate">
              {item.label}
              {item.countKey ? (
                <NavCount
                  base={counts[item.countKey] ?? 0}
                  more={counts.more?.[item.countKey]}
                  variant="text"
                />
              ) : null}
            </span>
          </Link>
        );
      })}
      {rest.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            className={tab(restActive)}
            data-more-menu
          >
            {restActive ? (
              <span
                aria-hidden
                className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-foreground"
              />
            ) : null}
            <Menu className="size-5" />
            <span>More{restCount > 0 ? ` (${restCount})` : ""}</span>
          </button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent
              side="bottom"
              className="max-h-[80dvh] gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)] md:hidden"
            >
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-2 gap-2 overflow-y-auto px-4 pb-4">
                {items.map((item) => {
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={hrefOf(item)}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium active:bg-muted",
                        active ? "border-foreground/30 bg-muted" : "text-muted-foreground",
                      )}
                    >
                      <item.icon className="size-5 shrink-0" />
                      <span className="min-w-0 flex-1 leading-tight">{item.label}</span>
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
              </div>
            </SheetContent>
          </Sheet>
        </>
      ) : null}
    </nav>
  );
}

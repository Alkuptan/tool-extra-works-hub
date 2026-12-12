"use client";

import { useEffect, useState } from "react";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Nav } from "@/components/shell/nav";
import type { NavCounts } from "@/components/shell/nav-config";
import type { Enums } from "@/lib/supabase/database.types";

/**
 * The menu, with its numbers arriving after the page: it shows what it knows
 * (`first`, then the last numbers) and takes the new ones when they come.
 *
 * Not a Suspense boundary on purpose: a screen drawn again after a save was
 * held back for a boundary whose part came late, and was then sometimes never
 * shown (plan 058, DECISIONS 0071).
 */
export function MenuWithCounts({
  role,
  first,
  counts,
  mobile,
}: {
  role: Enums<"app_role">;
  first: NavCounts;
  counts: Promise<NavCounts>;
  mobile?: boolean;
}) {
  const [known, setKnown] = useState(first);
  useEffect(() => {
    let wanted = true;
    counts.then(
      (arrived) => {
        if (wanted) setKnown(arrived);
      },
      () => {},
    );
    return () => {
      wanted = false;
    };
  }, [counts]);
  return mobile ? <MobileNav role={role} counts={known} /> : <Nav role={role} counts={known} />;
}

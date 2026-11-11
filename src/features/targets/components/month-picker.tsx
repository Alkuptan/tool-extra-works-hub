"use client";

import { usePathname, useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";

/** Picks the month in the URL (?month=2026-12), so a month can be bookmarked. */
export function MonthPicker({ month }: { month: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Input
      type="month"
      aria-label="Month"
      value={month.slice(0, 7)}
      onChange={(event) => {
        if (event.target.value) router.replace(`${pathname}?month=${event.target.value}`);
      }}
      className="w-44"
    />
  );
}

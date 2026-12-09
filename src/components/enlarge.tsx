"use client";

import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Around a list: an Enlarge button lays it over the whole screen (the menu,
 * the title and the filters are covered, nothing is reloaded), and Close or
 * the Esc key puts it back. What is inside works the same in both sizes.
 *
 * It sits under the dialogs (z-40), so a box opened from a row shows on top.
 */
export function Enlarge({ title, children }: { title: string; children: React.ReactNode }) {
  const [large, setLarge] = useState(false);

  useEffect(() => {
    if (!large) return;
    const onKey = (event: KeyboardEvent) => {
      // Esc closes a dialog first: only when none is open does it close the large view
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]')) setLarge(false);
    };
    window.addEventListener("keydown", onKey);
    // the page behind does not scroll under the large list
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [large]);

  return (
    <div className={cn(large && "fixed inset-0 z-40 flex flex-col gap-2 bg-background p-3")}>
      <div className="flex items-center justify-between gap-2 pb-2">
        <p className={cn("text-sm font-medium", !large && "sr-only")}>{title}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={large}
          onClick={() => setLarge((on) => !on)}
        >
          {large ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
          {large ? "Close large view" : "Enlarge"}
        </Button>
      </div>
      {children}
    </div>
  );
}

"use client";

import { Suspense, use } from "react";

function Number_({
  base,
  more,
  variant,
}: {
  base: number;
  more?: Promise<number>;
  variant: "badge" | "text";
}) {
  const total = base + (more ? use(more) : 0);
  if (total <= 0) return null;
  return variant === "badge" ? (
    <span className="ml-auto rounded-full bg-primary px-2 text-xs text-primary-foreground tabular-nums">
      {total}
    </span>
  ) : (
    <> ({total})</>
  );
}

/**
 * The small number beside a menu entry. `more` is a part that takes longer to
 * work out (the newsletters due): the number shows `base` at once and grows
 * when that part arrives, so no page waits for it.
 */
export function NavCount({
  base,
  more,
  variant,
}: {
  base: number;
  more?: Promise<number>;
  variant: "badge" | "text";
}) {
  return (
    <Suspense fallback={<Number_ base={base} variant={variant} />}>
      <Number_ base={base} more={more} variant={variant} />
    </Suspense>
  );
}

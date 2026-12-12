"use client";

import { useEffect, useState } from "react";

function Number_({ total, variant }: { total: number; variant: "badge" | "text" }) {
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
 * work out: the number shows `base` at once and grows when that part arrives,
 * so no page waits for it. (No Suspense boundary: see `MenuWithCounts`.)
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
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    if (!more) return;
    let wanted = true;
    more.then(
      (arrived) => {
        if (wanted) setExtra(arrived);
      },
      () => {},
    );
    return () => {
      wanted = false;
    };
  }, [more]);
  return <Number_ total={base + (more ? extra : 0)} variant={variant} />;
}

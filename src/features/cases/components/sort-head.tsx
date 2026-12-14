import Link from "@/components/link";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** A column heading that sorts the list on the server. `href` carries the next sort. */
export function SortHead({
  label,
  href,
  sorted,
  right,
  sticky,
}: {
  label: string;
  href: string;
  /** This column's current direction, or null when the list is sorted by another one. */
  sorted: "asc" | "desc" | "blank" | null;
  right?: boolean;
  /** The first column stays in view while the table scrolls sideways. */
  sticky?: boolean;
}) {
  return (
    <TableHead
      className={cn(right && "text-right", sticky && "sticky left-0 z-30 bg-background")}
      aria-sort={sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined}
      data-empty-first={sorted === "blank" ? "" : undefined}
    >
      <Link
        href={href}
        className="inline-flex items-center gap-1 hover:underline"
        title={
          sorted === "desc"
            ? "Click again to see the cases with nothing here first"
            : sorted === "blank"
              ? "The cases with nothing here are on top"
              : undefined
        }
      >
        {label}
        {sorted === "blank" ? (
          <span className="rounded bg-amber-100 px-1 text-xs font-normal text-amber-900">
            empty first
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"}
          </span>
        )}
      </Link>
    </TableHead>
  );
}

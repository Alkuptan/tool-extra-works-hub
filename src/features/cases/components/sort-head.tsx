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
  sorted: "asc" | "desc" | null;
  right?: boolean;
  /** The first column stays in view while the table scrolls sideways. */
  sticky?: boolean;
}) {
  return (
    <TableHead
      className={cn(right && "text-right", sticky && "sticky left-0 z-30 bg-background")}
      aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
    >
      <Link href={href} className="inline-flex items-center gap-1 hover:underline">
        {label}
        <span className="text-xs text-muted-foreground">
          {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"}
        </span>
      </Link>
    </TableHead>
  );
}

import Link from "next/link";
import { TableHead } from "@/components/ui/table";

/** A column heading that sorts the list on the server. `href` carries the next sort. */
export function SortHead({
  label,
  href,
  sorted,
  right,
}: {
  label: string;
  href: string;
  /** This column's current direction, or null when the list is sorted by another one. */
  sorted: "asc" | "desc" | null;
  right?: boolean;
}) {
  return (
    <TableHead
      className={right ? "text-right" : undefined}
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

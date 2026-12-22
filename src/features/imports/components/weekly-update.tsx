import Link from "@/components/link";
import { formatDate } from "@/lib/format";
import type { WeeklyLine } from "../weekly";

/**
 * The admin's reminder on Due actions: the files of the weekly update, each
 * with its last upload. Amber while one is still due this week.
 */
export function WeeklyUpdate({ lines }: { lines: WeeklyLine[] }) {
  const due = lines.filter((line) => line.due).length;
  return (
    <details
      data-weekly-update
      data-weekly-due={due}
      open={due > 0}
      className={
        due > 0
          ? "rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          : "rounded-lg border p-3 text-sm text-muted-foreground"
      }
    >
      <summary className="cursor-pointer font-medium">
        {due > 0
          ? `Weekly update: ${due} of ${lines.length} files not uploaded yet this week`
          : "Weekly update: every file was uploaded this week"}
      </summary>
      <ul className="mt-2 space-y-1.5">
        {lines.map((line) => (
          <li key={line.key} className="flex flex-wrap items-baseline gap-x-2">
            <span aria-hidden>{line.due ? "○" : "✓"}</span>
            <span className={line.due ? "font-medium" : undefined}>{line.label}</span>
            <span className="text-xs opacity-80">
              {line.last ? `last uploaded ${formatDate(line.last)}` : "never uploaded"}
            </span>
            {line.due ? (
              <Link href={line.where} className="text-xs font-medium underline">
                Upload on {line.place}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs opacity-80">
        The week starts on Sunday. A file counts once its upload is applied.
      </p>
    </details>
  );
}

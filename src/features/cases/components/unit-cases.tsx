import Link from "@/components/link";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { STATUS_LABELS } from "../labels";
import type { UnitCase } from "../queries";

/**
 * The unit's cases side by side on a case page: a click steps to another
 * quotation of the same unit, on the same tab, without going back to the list.
 */
export function UnitCases({
  unitCode,
  cases,
  currentId,
  tab,
}: {
  unitCode: string;
  cases: UnitCase[];
  currentId: string;
  /** The tab open now, kept on the next case ("" for the first tab). */
  tab: string;
}) {
  if (cases.length < 2) return null;
  return (
    <nav aria-label={`Cases of ${unitCode}`} className="flex flex-col gap-1.5">
      <p className="text-xs text-muted-foreground">
        {cases.length} cases on {unitCode}
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {cases.map((c) => {
          const here = c.id === currentId;
          return (
            <Link
              key={c.id}
              href={`/cases/${c.id}${tab ? `?tab=${tab}` : ""}`}
              aria-current={here ? "page" : undefined}
              className={cn(
                "flex min-w-40 shrink-0 flex-col rounded-lg border px-3 py-2 text-sm",
                here ? "border-foreground bg-muted" : "hover:bg-muted/50",
              )}
            >
              <span className="font-medium">
                {c.caseRef}
                {c.quotationId ? (
                  <span className="font-normal text-muted-foreground"> · Q {c.quotationId}</span>
                ) : null}
              </span>
              <span className="max-w-56 truncate text-xs text-muted-foreground">
                {c.scope ?? "—"}
              </span>
              <span className="text-xs">
                {STATUS_LABELS[c.status as keyof typeof STATUS_LABELS] ?? c.status ?? ""}
                {c.poc !== null ? ` · ${formatPercent(c.poc)}` : ""}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

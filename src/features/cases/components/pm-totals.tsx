import Link from "@/components/link";
import { Badge } from "@/components/ui/badge";
import { TableHead, TableRow } from "@/components/ui/table";
import { EMAIL_KINDS } from "@/features/client-emails/schema";
import { formatEgp, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The parts of a project manager's cases list that cover EVERY open case of
 * theirs, whatever is filtered. They take the longest to read, so the page
 * hands them over as promises and shows the rows first (plan 043): each part
 * here waits for its own promise inside a Suspense boundary.
 */
export type PmTotals = {
  openCases: number;
  totalAmount: number;
  earned: number;
  hasTargets: boolean;
  monthTotal: number;
  totalAchieved: number;
  notUpdated: number;
};

/** The two badges beside the title. */
export async function PmBadges({ totals }: { totals: Promise<PmTotals> }) {
  const t = await totals;
  return (
    <>
      <Badge variant={t.notUpdated > 0 ? "destructive" : "secondary"}>
        {t.notUpdated} not updated this week
      </Badge>
      {t.hasTargets ? (
        <Badge variant="secondary">Target this month: EGP {formatEgp(t.monthTotal)}</Badge>
      ) : null}
    </>
  );
}

/** The totals row under the headings. */
export async function PmTotalsRow({
  totals,
  columns,
}: {
  totals: Promise<PmTotals>;
  columns: { key: string; right?: boolean }[];
}) {
  const t = await totals;
  if (t.openCases === 0) return null;
  // the progress box in its usual last place stands after the month's figures
  const boxLast = columns[columns.length - 1]?.key === "entry";
  return (
    <TableRow className="bg-muted/60 text-xs font-medium hover:bg-muted/60">
      {(boxLast ? columns.slice(0, -1) : columns).map((column, index) => (
        <TableHead
          key={column.key}
          // on a phone the totals are a line of small boxes, each with its name
          data-label={
            index === 0 ? "All open" : column.key === "amount" ? "Invoice amount" : undefined
          }
          className={cn(
            "h-8 text-foreground",
            column.right && "text-right tabular-nums",
            index === 0 && "sticky left-0 z-30 bg-muted",
          )}
        >
          {index === 0
            ? `${t.openCases} open case${t.openCases === 1 ? "" : "s"}`
            : column.key === "amount"
              ? formatEgp(t.totalAmount)
              : ""}
        </TableHead>
      ))}
      <TableHead className="h-8 text-right text-foreground tabular-nums" data-label="Progress">
        {t.totalAmount > 0 ? formatPercent(t.earned / t.totalAmount, 1) : "—"}
      </TableHead>
      <TableHead className="h-8 text-right text-foreground tabular-nums" data-label="Target">
        {t.hasTargets ? `EGP ${formatEgp(t.monthTotal)}` : "—"}
      </TableHead>
      <TableHead
        data-label="Achieved"
        className={cn(
          "h-8 text-right tabular-nums",
          t.hasTargets && t.totalAchieved >= t.monthTotal ? "text-emerald-700" : "text-foreground",
        )}
      >
        EGP {formatEgp(t.totalAchieved)}
      </TableHead>
      {boxLast ? <TableHead className="h-8" /> : null}
    </TableRow>
  );
}

/** The row shown in the totals' place until they arrive: the same height, so nothing jumps. */
export function PmTotalsRowWaiting({ span }: { span: number }) {
  return (
    <TableRow className="bg-muted/60 text-xs hover:bg-muted/60">
      <TableHead className="h-8 text-muted-foreground" colSpan={span}>
        Totals…
      </TableHead>
    </TableRow>
  );
}

type DueEmail = {
  case_id: string | null;
  case_ref: string | null;
  kind: string | null;
  days_waiting: number | null;
};

/** The box of emails waiting to be sent. */
export async function PmDueEmails({
  emails,
  shown,
}: {
  emails: Promise<DueEmail[]>;
  shown: number;
}) {
  const due = await emails;
  if (due.length === 0) return null;
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
      <p className="text-sm font-medium">Emails to send ({due.length})</p>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {due.slice(0, shown).map((e) => (
          <li key={`${e.case_id}-${e.kind}`}>
            <Link href={`/cases/${e.case_id}`} className="font-medium hover:underline">
              {e.case_ref}
            </Link>{" "}
            · {EMAIL_KINDS[e.kind as keyof typeof EMAIL_KINDS] ?? e.kind} email · waiting{" "}
            {e.days_waiting ?? 0} day{e.days_waiting === 1 ? "" : "s"}
          </li>
        ))}
      </ul>
      {due.length > shown ? (
        <p className="mt-2 text-sm text-muted-foreground">
          and {due.length - shown} more —{" "}
          <Link href="/attention" className="font-medium hover:underline">
            see Due actions
          </Link>
        </p>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { PocInput } from "@/features/cases/components/poc-input";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { STREAM_LABELS } from "@/features/cases/labels";
import { listMyCases } from "@/features/cases/queries";
import { listMonthTargets } from "@/features/targets/queries";
import { listEmailStatus } from "@/features/client-emails/queries";
import { EMAIL_KINDS } from "@/features/client-emails/schema";
import { currentMonthInCairo } from "@/features/targets/schema";

/** Saturday that starts the current week, as YYYY-MM-DD (Cairo). */
function currentWeekStart(): string {
  const cairo = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const sinceSaturday = (cairo.getDay() + 1) % 7;
  cairo.setDate(cairo.getDate() - sinceSaturday);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${cairo.getFullYear()}-${pad(cairo.getMonth() + 1)}-${pad(cairo.getDate())}`;
}

export default async function MyCasesPage() {
  await requireRolePage("project_manager", "admin");
  const month = currentMonthInCairo();
  const [cases, targets, dueEmails] = await Promise.all([
    listMyCases(),
    listMonthTargets(month),
    listEmailStatus({ state: "due" }),
  ]);
  // Only an issued month counts here (RLS already hides drafts from PMs).
  const targetByCase = new Map(
    targets.filter((t) => t.month_status === "issued").map((t) => [t.case_id, t]),
  );
  const monthTotal = cases.reduce(
    (sum, c) => sum + Number(targetByCase.get(c.id!)?.final_egp ?? 0),
    0,
  );
  const weekStart = currentWeekStart();
  const notUpdated = cases.filter((c) => !c.poc_week_start || c.poc_week_start < weekStart).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My cases"
        description="Your open cases. Type the current total progress of each one; the increment is worked out for you."
      >
        <Badge variant={notUpdated > 0 ? "destructive" : "secondary"}>
          {notUpdated} not updated this week
        </Badge>
        {targetByCase.size > 0 ? (
          <Badge variant="secondary">Target this month: EGP {formatEgp(monthTotal)}</Badge>
        ) : null}
      </PageHeader>
      {dueEmails.length > 0 ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
          <p className="text-sm font-medium">Emails to send ({dueEmails.length})</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {dueEmails.map((e) => (
              <li key={`${e.case_id}-${e.kind}`}>
                <Link href={`/cases/${e.case_id}`} className="font-medium hover:underline">
                  {e.case_ref}
                </Link>{" "}
                · {EMAIL_KINDS[e.kind as keyof typeof EMAIL_KINDS] ?? e.kind} email · waiting{" "}
                {e.days_waiting ?? 0} day{e.days_waiting === 1 ? "" : "s"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {cases.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No open cases are assigned to you. If that looks wrong, ask the admin to check that your
          login is linked to your name in the project managers list.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Case</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Value before VAT</TableHead>
              <TableHead className="text-right">Last progress</TableHead>
              <TableHead className="text-right">Target this month</TableHead>
              <TableHead>Current progress</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cases.map((c) => {
              const stale = !c.poc_week_start || c.poc_week_start < weekStart;
              return (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                      {c.case_ref}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {c.stream ? STREAM_LABELS[c.stream] : "No stream"}
                    </div>
                  </TableCell>
                  <TableCell>{c.unit_code ?? "—"}</TableCell>
                  <TableCell
                    className="max-w-56 truncate"
                    title={c.scope_of_work ?? c.service ?? ""}
                  >
                    {c.scope_of_work ?? c.service ?? "—"}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatEgp(c.amount_before_vat_egp)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPercent(c.poc_current)}
                    <div
                      className={
                        stale ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                      }
                    >
                      {c.poc_week_start ? `week of ${formatDate(c.poc_week_start)}` : "never"}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {targetByCase.has(c.id!) ? (
                      <>
                        +{formatPercent(targetByCase.get(c.id!)?.final_pct, 1)}
                        <div className="text-xs text-muted-foreground">
                          EGP {formatEgp(targetByCase.get(c.id!)?.final_egp)}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <PocInput caseId={c.id!} current={c.poc_current} canLower={false} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

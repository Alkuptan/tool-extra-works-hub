import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { listEmailStatus } from "@/features/client-emails/queries";
import { EMAIL_KINDS } from "@/features/client-emails/schema";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const STATES = [
  { key: "due", label: "Due" },
  { key: "sent", label: "Sent" },
] as const;
const KINDS = [
  { key: "", label: "Both emails" },
  { key: "welcome", label: "Welcome" },
  { key: "handover", label: "Work handover" },
] as const;

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin", "member");
  const raw = await searchParams;
  const state = first(raw.state) === "sent" ? "sent" : "due";
  const kindRaw = first(raw.kind);
  const kind = kindRaw === "welcome" || kindRaw === "handover" ? kindRaw : undefined;
  const rows = await listEmailStatus({ state, kind });

  const href = (change: Record<string, string>) => {
    const next = new URLSearchParams({ state, ...(kind ? { kind } : {}), ...change });
    for (const [k, v] of [...next.entries()]) if (!v) next.delete(k);
    return `/emails?${next.toString()}`;
  };
  const chip = (active: boolean) =>
    cn(
      "rounded-lg border px-3 py-1.5 text-sm",
      active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Emails"
        description="Welcome and work handover emails to clients: what is due, how long it has waited, and what was sent."
      >
        <Badge variant="secondary">{rows.length}</Badge>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {STATES.map((s) => (
          <Link key={s.key} href={href({ state: s.key })} className={chip(state === s.key)}>
            {s.label}
          </Link>
        ))}
        <span className="mx-2 border-l" />
        {KINDS.map((k) => (
          <Link key={k.key} href={href({ kind: k.key })} className={chip((kind ?? "") === k.key)}>
            {k.label}
          </Link>
        ))}
      </div>
      <Table className="table-fixed" style={{ minWidth: "900px" }}>
        <colgroup>
          <col style={{ width: "130px" }} />
          <col style={{ width: "120px" }} />
          <col style={{ width: "200px" }} />
          <col style={{ width: "160px" }} />
          <col style={{ width: "130px" }} />
          <col style={{ width: "160px" }} />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Case</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>PM</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>{state === "due" ? "Waiting" : "Sent on"}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                {state === "due" ? "Nothing is due." : "Nothing sent yet."}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={`${r.case_id}-${r.kind}`}>
                <TableCell className="truncate">
                  <Link href={`/cases/${r.case_id}`} className="font-medium hover:underline">
                    {r.case_ref}
                  </Link>
                </TableCell>
                <TableCell className="truncate">{r.unit_code ?? "—"}</TableCell>
                <TableCell className="truncate" title={r.client_name ?? ""}>
                  {r.client_name ?? "—"}
                </TableCell>
                <TableCell className="truncate" title={r.pm_names ?? ""}>
                  {r.pm_names ?? "Unassigned"}
                </TableCell>
                <TableCell>{EMAIL_KINDS[r.kind as keyof typeof EMAIL_KINDS] ?? r.kind}</TableCell>
                <TableCell>
                  {state === "due" ? (
                    <span
                      className={
                        (r.days_waiting ?? 0) > 3 ? "text-destructive tabular-nums" : "tabular-nums"
                      }
                    >
                      {r.days_waiting ?? 0} day{r.days_waiting === 1 ? "" : "s"}
                    </span>
                  ) : (
                    formatDate(r.sent_on)
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

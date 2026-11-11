import Link from "next/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import { CaseFilters } from "@/features/cases/components/case-filters";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { FEE_TYPE_LABELS, RECORD_CLASS_LABELS, STREAM_LABELS } from "@/features/cases/labels";
import { listCases } from "@/features/cases/queries";
import { PAGE_SIZE, caseFiltersSchema } from "@/features/cases/schema";
import { listAllPmOptions } from "@/features/project-managers/queries";

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // PMs have their own list; the register is for admins and viewers.
  await requireRolePage("admin", "member");
  const raw = await searchParams;

  // Each filter is validated on its own, so one bad value never drops the rest.
  const picked: Record<string, unknown> = {};
  for (const key of ["q", "system", "stream", "category", "status", "pm", "page"] as const) {
    const one = caseFiltersSchema.shape[key].safeParse(first(raw[key]));
    if (one.success && one.data !== undefined && one.data !== "") picked[key] = one.data;
  }
  // Record class defaults to Active: 7,000+ historic invoices would bury the
  // live work. "all" lifts the default.
  const klassRaw = first(raw.klass);
  if (klassRaw !== "all") {
    const klass = caseFiltersSchema.shape.klass.safeParse(klassRaw);
    picked.klass = klass.success && klass.data ? klass.data : "active";
  }
  const filters = caseFiltersSchema.parse(picked);

  const [{ rows, total }, pms] = await Promise.all([listCases(filters), listAllPmOptions()]);
  const page = filters.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function pageHref(target: number): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      const one = first(value);
      if (one && key !== "page") params.set(key, one);
    }
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `/cases?${query}` : "/cases";
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="All cases"
        description="One case is one paid extra-works invoice. Amounts are in EGP before VAT."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} cases</Badge>
      </PageHeader>
      <CaseFilters pms={pms} />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Case</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Scope</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>PM</TableHead>
            <TableHead className="text-right">Value</TableHead>
            <TableHead className="text-right">Progress</TableHead>
            <TableHead className="text-right">Backlog</TableHead>
            <TableHead>Invoiced</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                No cases match these filters.
              </TableCell>
            </TableRow>
          ) : (
            rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                    {c.case_ref}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {c.category === "fees"
                      ? `Fees · ${c.fee_type ? FEE_TYPE_LABELS[c.fee_type] : ""}`
                      : c.stream
                        ? STREAM_LABELS[c.stream]
                        : "No stream"}
                    {c.record_class && c.record_class !== "active"
                      ? ` · ${RECORD_CLASS_LABELS[c.record_class]}`
                      : ""}
                  </div>
                </TableCell>
                <TableCell>{c.unit_code ?? "—"}</TableCell>
                <TableCell className="max-w-44 truncate" title={c.client_name ?? ""}>
                  {c.client_name ?? "—"}
                </TableCell>
                <TableCell className="max-w-48 truncate" title={c.scope_of_work ?? c.service ?? ""}>
                  {c.scope_of_work ?? c.service ?? "—"}
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.status} />
                  {c.value_changed_flag ? (
                    <div className="text-xs text-destructive">value changed in import</div>
                  ) : null}
                </TableCell>
                <TableCell className="max-w-40 truncate" title={c.pm_names ?? ""}>
                  {c.pm_names ?? "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(c.amount_before_vat_egp)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.category === "fees" ? "—" : formatPercent(c.poc_current)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatEgp(c.backlog_egp)}
                </TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(c.invoice_date)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page {page} of {pages}
        </p>
        <div className="flex gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(page - 1)}>Previous</Link>
            </Button>
          ) : null}
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(page + 1)}>Next</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

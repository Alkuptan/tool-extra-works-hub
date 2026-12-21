"use client";

import Link from "@/components/link";
import { useGrowingRows } from "@/components/grow-rows";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatPercent } from "@/lib/format";
import { cellSortValue } from "@/lib/sort";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { statusTone, type CaseStatus } from "@/features/cases/labels";

/** One case of a Due actions list, as plain values. */
export type DueCaseRow = {
  id: string;
  /** Where the action is done. */
  href: string;
  unit: string;
  stream: string;
  quotation: number | null;
  scope: string;
  status: string;
  schedule: string | null;
  pm: string;
  poc: number | null;
  pocWeek: string | null;
  maxContractual: string | null;
};

const text = (value: string) => cellSortValue(value);

/** The cases of one due action: the first 50, the rest on scroll (plan 055). */
export function DueCasesTable({ rows }: { rows: DueCaseRow[] }) {
  const { shown, head, footer } = useGrowingRows(rows);
  return (
    <ScrollTable minWidth={1040} footer={footer} cards>
      <colgroup>
        {[130, 140, 100, 190, 190, 170, 100, 130].map((width, index) => (
          <col key={index} style={{ width: `${width}px` }} />
        ))}
      </colgroup>
      <TableHeader className={STICKY_HEAD}>
        <TableRow>
          <TableHead {...head("Unit", (r) => text(r.unit))}>Unit</TableHead>
          <TableHead {...head("Stream", (r) => text(r.stream))}>Stream</TableHead>
          <TableHead {...head("Quotation", (r) => r.quotation)}>Quotation</TableHead>
          <TableHead {...head("Scope", (r) => text(r.scope))}>Scope</TableHead>
          <TableHead
            {...head("Status", (r) =>
              text(statusTone(r.status as CaseStatus, r.schedule).label ?? ""),
            )}
          >
            Status
          </TableHead>
          <TableHead {...head("PM", (r) => text(r.pm))}>PM</TableHead>
          <TableHead className="text-right" {...head("Progress", (r) => r.poc)}>
            Progress
          </TableHead>
          <TableHead {...head("Max contractual", (r) => text(r.maxContractual ?? ""))}>
            Max contractual
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shown.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="truncate">
              <Link href={c.href} className="font-medium hover:underline">
                {c.unit || "—"}
              </Link>
            </TableCell>
            <TableCell>{c.stream || "—"}</TableCell>
            <TableCell className="tabular-nums">{c.quotation ?? "—"}</TableCell>
            <TableCell className="truncate" title={c.scope}>
              {c.scope || "—"}
            </TableCell>
            <TableCell>
              <StatusBadge status={c.status as CaseStatus} schedule={c.schedule} />
            </TableCell>
            <TableCell className="truncate" title={c.pm}>
              {c.pm || "—"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPercent(c.poc)}
              {c.pocWeek ? (
                <span className="block text-xs text-muted-foreground">{formatDate(c.pocWeek)}</span>
              ) : null}
            </TableCell>
            <TableCell className="whitespace-nowrap">{formatDate(c.maxContractual)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ScrollTable>
  );
}

/** One unit whose newsletter is due, as plain values. */
export type DueNewsletterRow = {
  /** The unit. */
  id: string;
  unitCode: string;
  clientName: string | null;
  pm: string | null;
  sentOn: string | null;
  dueOn: string | null;
  daysWaiting: number | null;
};

/** The units whose newsletter is due: the first 50, the rest on scroll (plan 055). */
export function DueNewslettersTable({ rows }: { rows: DueNewsletterRow[] }) {
  const { shown, head, footer } = useGrowingRows(rows);
  return (
    <ScrollTable minWidth={900} footer={footer} cards>
      <colgroup>
        {[150, 220, 190, 130, 130, 110].map((width, index) => (
          <col key={index} style={{ width: `${width}px` }} />
        ))}
      </colgroup>
      <TableHeader className={STICKY_HEAD}>
        <TableRow>
          <TableHead {...head("Unit", (r) => text(r.unitCode))}>Unit</TableHead>
          <TableHead {...head("Client", (r) => text(r.clientName ?? ""))}>Client</TableHead>
          <TableHead {...head("PM", (r) => text(r.pm ?? ""))}>PM</TableHead>
          <TableHead {...head("Last sent", (r) => text(r.sentOn ?? "Never sent"))}>
            Last sent
          </TableHead>
          <TableHead {...head("Due since", (r) => text(r.dueOn ?? "Now"))}>Due since</TableHead>
          <TableHead className="text-right" {...head("Days waiting", (r) => r.daysWaiting)}>
            Days waiting
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shown.map((n) => (
          <TableRow key={n.id}>
            <TableCell className="truncate">
              <Link href={`/newsletters/units/${n.id}`} className="font-medium hover:underline">
                {n.unitCode}
              </Link>
            </TableCell>
            <TableCell className="truncate" title={n.clientName ?? ""}>
              {n.clientName ?? "—"}
            </TableCell>
            <TableCell className="truncate" title={n.pm ?? ""}>
              {n.pm ?? "—"}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {n.sentOn ? formatDate(n.sentOn) : "Never sent"}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {n.dueOn ? formatDate(n.dueOn) : "Now"}
            </TableCell>
            <TableCell className="text-right tabular-nums">{n.daysWaiting ?? "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ScrollTable>
  );
}

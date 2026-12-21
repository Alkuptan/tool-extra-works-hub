"use client";

import { FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatEgp } from "@/lib/format";
import { CONTRACTOR_LABELS } from "../match";
import type { SavedInvoice } from "../queries";

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const add = (list: (number | null)[]) => list.reduce<number>((total, n) => total + (n ?? 0), 0);

/** The months whose approved invoices are kept (plan 079): open one again, or remove it. */
export function SavedMonths({
  saved,
  busy,
  onOpen,
  onRemove,
}: {
  saved: SavedInvoice[];
  busy: boolean;
  onOpen: (month: string) => void;
  onRemove: (month: string) => void;
}) {
  const months = [...new Set(saved.map((row) => row.month))];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Saved months</CardTitle>
        <CardDescription>
          The invoices you approved, month by month: each line of the contractor&apos;s file with
          the total you approved. The figures are those of the day it was saved; Open sets the same
          lines against the tool as it is today.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {months.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-saved-empty>
            No month is saved yet. Review a month&apos;s files, set the approved totals, then press
            Save.
          </p>
        ) : (
          <Table data-saved-months>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead className="text-right">Lines kept</TableHead>
                <TableHead className="text-right">Invoice claimed</TableHead>
                <TableHead className="text-right">Invoice approved</TableHead>
                <TableHead className="text-right">Revenue on approved</TableHead>
                <TableHead className="text-right">Revenue, PM progress</TableHead>
                <TableHead>Saved</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.flatMap((month) => {
                const files = saved.filter((row) => row.month === month);
                const label = monthName.format(new Date(`${month}T00:00:00Z`));
                return [
                  ...files.map((file, index) => (
                    <TableRow key={`${month}-${file.system}-${file.contractor}`}>
                      <TableCell className="font-medium">{index === 0 ? label : ""}</TableCell>
                      <TableCell className="max-w-72 truncate" title={file.fileName}>
                        {CONTRACTOR_LABELS[file.contractor]} · {file.system}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {file.linesKept.toLocaleString("en-GB")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(file.invoiceClaimed)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(file.invoiceApproved)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(file.revenueApproved)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(file.revenuePm)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(file.savedAt)}
                        {file.savedBy ? ` · ${file.savedBy}` : ""}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  )),
                  <TableRow
                    key={`${month}-total`}
                    className="font-semibold"
                    data-saved-month={month}
                  >
                    <TableCell />
                    <TableCell>Total, {label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {add(files.map((file) => file.linesKept)).toLocaleString("en-GB")}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(add(files.map((file) => file.invoiceClaimed)))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(add(files.map((file) => file.invoiceApproved)))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(add(files.map((file) => file.revenueApproved)))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(add(files.map((file) => file.revenuePm)))}
                    </TableCell>
                    <TableCell />
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => onOpen(month)}
                      >
                        <FolderOpen aria-hidden className="size-4" />
                        Open
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Remove ${label}`}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remove what is saved for ${label}? The approved totals of that month are deleted and cannot be brought back.`,
                            )
                          ) {
                            onRemove(month);
                          }
                        }}
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>,
                ];
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

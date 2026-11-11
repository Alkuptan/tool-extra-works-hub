"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NativeSelect } from "@/components/native-select";
import { formatDate, formatEgp } from "@/lib/format";
import { assignMany } from "../actions";
import { STREAM_LABELS } from "../labels";
import type { CaseListRow } from "../queries"; // type-only: erased, safe from a client file
import type { PmOption } from "./assign-form";

/** Open works cases nobody holds. Tick some, choose a PM, assign. */
export function AssignmentQueue({ cases, pms }: { cases: CaseListRow[]; pms: PmOption[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pmId, setPmId] = useState("");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  // A works case needs its stream before it can be assigned.
  const assignable = cases.filter((c) => c.stream);

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function assign() {
    startTransition(async () => {
      const result = await assignMany({ caseIds: [...selected], pmId, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSelected(new Set());
      if (result.data.failed.length > 0) {
        toast.error(
          `${result.data.assigned} assigned, ${result.data.failed.length} refused: ${result.data.failed[0]?.reason}`,
        );
      } else {
        toast.success(
          `${result.data.assigned} case${result.data.assigned === 1 ? "" : "s"} assigned.`,
        );
      }
    });
  }

  if (cases.length === 0) {
    return <p className="text-sm text-muted-foreground">Every open case has a project manager.</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2">
        <NativeSelect
          aria-label="Project manager"
          value={pmId}
          onChange={(event) => setPmId(event.target.value)}
          className="w-64"
        >
          <option value="">— choose a project manager —</option>
          {pms.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
        </NativeSelect>
        <Input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Optional note"
          className="w-64"
        />
        <Button onClick={assign} disabled={isPending || !pmId || selected.size === 0}>
          {isPending ? "Assigning…" : `Assign ${selected.size || ""}`}
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                aria-label="Select all"
                checked={assignable.length > 0 && selected.size === assignable.length}
                onCheckedChange={(checked) =>
                  setSelected(checked === true ? new Set(assignable.map((c) => c.id!)) : new Set())
                }
              />
            </TableHead>
            <TableHead>Case</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Scope</TableHead>
            <TableHead>Stream</TableHead>
            <TableHead className="text-right">Value before VAT</TableHead>
            <TableHead>Invoiced</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cases.map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                <Checkbox
                  aria-label={`Select ${c.case_ref}`}
                  checked={selected.has(c.id!)}
                  disabled={!c.stream}
                  onCheckedChange={(checked) => toggle(c.id!, checked === true)}
                />
              </TableCell>
              <TableCell>
                <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                  {c.case_ref}
                </Link>
              </TableCell>
              <TableCell>{c.unit_code ?? "—"}</TableCell>
              <TableCell className="max-w-64 truncate" title={c.scope_of_work ?? c.service ?? ""}>
                {c.scope_of_work ?? c.service ?? "—"}
              </TableCell>
              <TableCell>
                {c.stream ? (
                  STREAM_LABELS[c.stream]
                ) : (
                  <span className="text-destructive">Set the stream on the case first</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatEgp(c.amount_before_vat_egp)}
              </TableCell>
              <TableCell className="whitespace-nowrap">{formatDate(c.invoice_date)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

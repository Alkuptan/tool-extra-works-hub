"use client";

import { useState, useTransition } from "react";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { bulkSaveCases } from "../actions";
import { STATUS_LABELS, STREAM_LABELS, type CaseStatus } from "../labels";
import type { BulkField } from "../schema";

export type BulkRow = {
  id: string;
  unit: string;
  quotation: string;
  pmNames: string;
  progress: string;
  maxContractual: string;
  /** The stored values of the cells that can be changed, as text. */
  values: Record<BulkField, string>;
};

type NewRow = {
  key: number;
  financeSystem: string;
  unitCode: string;
  stream: string;
  quotationId: string;
  invoicePaidOn: string;
  amountBeforeVat: string;
  scopeOfWork: string;
  contractualDurationDays: string;
  durationDays: string;
  pmId: string;
};

// Not started, In progress and Completed follow the progress (0051); Hold is
// entered and left through its own flow; Fees is not a works status. What is
// left to choose here is closing a case. Reopening one is done on its page.
const STATUS_CHOICES: CaseStatus[] = ["cancelled", "void"];

const WIDTHS = [40, 130, 150, 100, 150, 130, 190, 150, 190, 110, 110, 90, 130];
const cellInput =
  "h-8 rounded-sm border-transparent bg-transparent px-1.5 shadow-none hover:border-input";
const changed = "bg-amber-100 dark:bg-amber-900/40";

/**
 * All cases as a sheet (admin). Type straight into the cells, tick rows to
 * give them to a PM in one go, add new cases as rows on top. Nothing is saved
 * until "Save": then every change goes in together under one note, or none.
 */
export function BulkGrid({ rows, pms }: { rows: BulkRow[]; pms: { id: string; name: string }[] }) {
  const router = useRouter();
  const [edits, setEdits] = useState<Record<string, Partial<Record<BulkField, string>>>>({});
  const [pmEdits, setPmEdits] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [newRows, setNewRows] = useState<NewRow[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [bulkPm, setBulkPm] = useState("");
  const [bulkDays, setBulkDays] = useState("");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  function setCell(row: BulkRow, field: BulkField, value: string) {
    setEdits((all) => {
      const mine = { ...(all[row.id] ?? {}) };
      if (value === row.values[field]) delete mine[field];
      else mine[field] = value;
      const next = { ...all };
      if (Object.keys(mine).length === 0) delete next[row.id];
      else next[row.id] = mine;
      return next;
    });
  }
  const cell = (row: BulkRow, field: BulkField) => edits[row.id]?.[field] ?? row.values[field];
  const dirty = (row: BulkRow, field: BulkField) => edits[row.id]?.[field] !== undefined;

  function setPm(id: string, pmId: string) {
    setPmEdits((all) => {
      const next = { ...all };
      if (pmId) next[id] = pmId;
      else delete next[id];
      return next;
    });
  }

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const allSelected = rows.length > 0 && selected.size === rows.length;

  function assignSelected() {
    if (!bulkPm || selected.size === 0) return;
    setPmEdits((all) => {
      const next = { ...all };
      for (const id of selected) next[id] = bulkPm;
      return next;
    });
    setSelected(new Set());
  }

  // One number of contractual days for every ticked row: it lands in their
  // cells like a typed value, to be saved (or discarded) with the rest.
  const daysOk = /^\d+$/.test(bulkDays.trim()) && Number(bulkDays) >= 1 && Number(bulkDays) <= 3650;
  function setDaysOnSelected() {
    if (!daysOk || selected.size === 0) return;
    const value = String(Number(bulkDays));
    for (const row of rows) {
      if (selected.has(row.id)) setCell(row, "contractual_duration_days", value);
    }
    setSelected(new Set());
    setBulkDays("");
  }

  function addRow() {
    setNewRows((list) => [
      {
        key: nextKey,
        financeSystem: "GS",
        unitCode: "",
        stream: "after_delivery",
        quotationId: "",
        invoicePaidOn: "",
        amountBeforeVat: "",
        scopeOfWork: "",
        contractualDurationDays: "",
        durationDays: "",
        pmId: "",
      },
      ...list,
    ]);
    setNextKey((k) => k + 1);
  }
  const setNew = (key: number, field: keyof NewRow, value: string) =>
    setNewRows((list) => list.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const changeCount =
    Object.values(edits).reduce((n, e) => n + Object.keys(e).length, 0) +
    Object.keys(pmEdits).length +
    newRows.length;

  function discard() {
    setEdits({});
    setPmEdits({});
    setNewRows([]);
    setSelected(new Set());
  }

  function save() {
    startTransition(async () => {
      const result = await bulkSaveCases({
        changes: Object.entries(edits).flatMap(([caseId, fields]) =>
          Object.entries(fields).map(([field, value]) => ({ caseId, field, value })),
        ),
        assignments: Object.entries(pmEdits).map(([caseId, pmId]) => ({
          caseId,
          pmId: pmId === "none" ? "" : pmId,
        })),
        newCases: newRows.map((n) => ({
          financeSystem: n.financeSystem,
          unitCode: n.unitCode,
          stream: n.stream,
          quotationId: n.quotationId,
          invoicePaidOn: n.invoicePaidOn,
          amountBeforeVat: n.amountBeforeVat,
          scopeOfWork: n.scopeOfWork,
          contractualDurationDays: n.contractualDurationDays,
          durationDays: n.durationDays,
          pmId: n.pmId,
        })),
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { changed: c, assigned, added } = result.data;
      toast.success(
        `Saved: ${c} field${c === 1 ? "" : "s"}, ${assigned} assigned, ${added} added.`,
      );
      discard();
      setNote("");
      router.refresh();
    });
  }

  const pmName = (id: string) => pms.find((p) => p.id === id)?.name ?? "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button type="button" size="sm" variant="outline" onClick={addRow}>
          <Plus className="mr-1 h-4 w-4" />
          Add a case
        </Button>
        <span className="ml-2 text-muted-foreground">
          {selected.size > 0 ? `${selected.size} ticked — give to` : "Tick rows to give them to"}
        </span>
        <NativeSelect
          aria-label="PM for the ticked rows"
          className="w-52"
          value={bulkPm}
          onChange={(event) => setBulkPm(event.target.value)}
        >
          <option value="">Choose a PM…</option>
          {pms.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
        </NativeSelect>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!bulkPm || selected.size === 0}
          onClick={assignSelected}
        >
          Apply to ticked rows
        </Button>
        <span className="ml-2 text-muted-foreground">or set their contractual days</span>
        <Input
          aria-label="Contractual days for the ticked rows"
          className="h-8 w-24"
          type="number"
          min={1}
          max={3650}
          inputMode="numeric"
          value={bulkDays}
          onChange={(event) => setBulkDays(event.target.value)}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!daysOk || selected.size === 0}
          onClick={setDaysOnSelected}
        >
          Set days on ticked rows
        </Button>
      </div>

      <ScrollTable minWidth={WIDTHS.reduce((a, b) => a + b, 0)} reserve={170}>
        <colgroup>
          {WIDTHS.map((width, index) => (
            <col key={index} style={{ width: `${width}px` }} />
          ))}
        </colgroup>
        <TableHeader className={STICKY_HEAD}>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label="Tick every row"
                checked={allSelected}
                onCheckedChange={() =>
                  setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))
                }
              />
            </TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Stream</TableHead>
            <TableHead>Quotation</TableHead>
            <TableHead>Invoice paid on</TableHead>
            <TableHead className="text-right">Invoice amount</TableHead>
            <TableHead>Scope</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>PM</TableHead>
            <TableHead className="text-right">Contractual days</TableHead>
            <TableHead className="text-right">Planned days</TableHead>
            <TableHead className="text-right">Progress</TableHead>
            <TableHead>Max contractual</TableHead>
          </TableRow>
        </TableHeader>
        <SortBody>
          {newRows.map((n) => (
            <TableRow key={`new-${n.key}`} className={changed} data-sort-fixed="">
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  aria-label="Remove this new case"
                  onClick={() => setNewRows((list) => list.filter((r) => r.key !== n.key))}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: unit"
                  placeholder="Unit"
                  className={cellInput}
                  value={n.unitCode}
                  onChange={(e) => setNew(n.key, "unitCode", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <NativeSelect
                  aria-label="New case: stream"
                  className={cellInput}
                  value={n.stream}
                  onChange={(e) => setNew(n.key, "stream", e.target.value)}
                >
                  {Object.entries(STREAM_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: quotation"
                  type="number"
                  className={cellInput}
                  value={n.quotationId}
                  onChange={(e) => setNew(n.key, "quotationId", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: invoice paid on"
                  type="date"
                  className={cellInput}
                  value={n.invoicePaidOn}
                  onChange={(e) => setNew(n.key, "invoicePaidOn", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: invoice amount"
                  type="number"
                  step="any"
                  placeholder="Before VAT"
                  className={cn(cellInput, "text-right")}
                  value={n.amountBeforeVat}
                  onChange={(e) => setNew(n.key, "amountBeforeVat", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: scope"
                  className={cellInput}
                  value={n.scopeOfWork}
                  onChange={(e) => setNew(n.key, "scopeOfWork", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <NativeSelect
                  aria-label="New case: finance system"
                  className={cellInput}
                  value={n.financeSystem}
                  onChange={(e) => setNew(n.key, "financeSystem", e.target.value)}
                >
                  <option value="GS">New · Gouna Services</option>
                  <option value="RE">New · OD Real Estate</option>
                </NativeSelect>
              </TableCell>
              <TableCell>
                <NativeSelect
                  aria-label="New case: PM"
                  className={cellInput}
                  value={n.pmId}
                  onChange={(e) => setNew(n.key, "pmId", e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {pms.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
                </NativeSelect>
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: contractual days"
                  type="number"
                  className={cn(cellInput, "text-right")}
                  value={n.contractualDurationDays}
                  onChange={(e) => setNew(n.key, "contractualDurationDays", e.target.value)}
                />
              </TableCell>
              <TableCell>
                <Input
                  aria-label="New case: planned days"
                  type="number"
                  className={cn(cellInput, "text-right")}
                  value={n.durationDays}
                  onChange={(e) => setNew(n.key, "durationDays", e.target.value)}
                />
              </TableCell>
              <TableCell className="text-right text-muted-foreground">—</TableCell>
              <TableCell className="text-muted-foreground">—</TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && newRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={WIDTHS.length} className="h-24 text-center text-muted-foreground">
                No cases match these filters.
              </TableCell>
            </TableRow>
          ) : null}
          {rows.map((row) => {
            const status = cell(row, "status");
            return (
              <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                <TableCell>
                  <Checkbox
                    aria-label={`Tick ${row.unit}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={() => toggle(row.id)}
                  />
                </TableCell>
                <TableCell className="truncate">
                  <Link
                    href={`/cases/${row.id}`}
                    className="font-medium hover:underline"
                    title="Open the case"
                  >
                    {row.unit || "—"}
                  </Link>
                </TableCell>
                <TableCell className={cn(dirty(row, "stream") && changed)}>
                  <NativeSelect
                    aria-label={`${row.unit}: stream`}
                    className={cellInput}
                    value={cell(row, "stream")}
                    onChange={(e) => setCell(row, "stream", e.target.value)}
                  >
                    {row.values.stream === "" ? <option value="">Not set</option> : null}
                    {Object.entries(STREAM_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell className="tabular-nums">{row.quotation || "—"}</TableCell>
                <TableCell className={cn(dirty(row, "invoice_paid_on") && changed)}>
                  <Input
                    aria-label={`${row.unit}: invoice paid on`}
                    type="date"
                    className={cellInput}
                    value={cell(row, "invoice_paid_on")}
                    onChange={(e) => setCell(row, "invoice_paid_on", e.target.value)}
                  />
                </TableCell>
                <TableCell className={cn(dirty(row, "amount_before_vat_egp") && changed)}>
                  <Input
                    aria-label={`${row.unit}: invoice amount`}
                    type="number"
                    step="any"
                    className={cn(cellInput, "text-right tabular-nums")}
                    value={cell(row, "amount_before_vat_egp")}
                    onChange={(e) => setCell(row, "amount_before_vat_egp", e.target.value)}
                  />
                </TableCell>
                <TableCell className={cn(dirty(row, "scope_of_work") && changed)}>
                  <Input
                    aria-label={`${row.unit}: scope`}
                    className={cellInput}
                    value={cell(row, "scope_of_work")}
                    onChange={(e) => setCell(row, "scope_of_work", e.target.value)}
                  />
                </TableCell>
                <TableCell className={cn(dirty(row, "status") && changed)}>
                  <NativeSelect
                    aria-label={`${row.unit}: status`}
                    className={cellInput}
                    value={status}
                    // Hold is entered and left through a request, not here
                    disabled={row.values.status === "hold"}
                    onChange={(e) => setCell(row, "status", e.target.value)}
                  >
                    {STATUS_CHOICES.includes(row.values.status as CaseStatus) ? null : (
                      <option value={row.values.status}>
                        {STATUS_LABELS[row.values.status as CaseStatus] ?? row.values.status}
                      </option>
                    )}
                    {STATUS_CHOICES.map((key) => (
                      <option key={key} value={key}>
                        {STATUS_LABELS[key]}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell className={cn(pmEdits[row.id] && changed)}>
                  <NativeSelect
                    aria-label={`${row.unit}: PM`}
                    className={cellInput}
                    value={pmEdits[row.id] ?? ""}
                    onChange={(e) => setPm(row.id, e.target.value)}
                    title={pmEdits[row.id] ? `Was: ${row.pmNames || "Unassigned"}` : undefined}
                  >
                    <option value="">{row.pmNames || "Unassigned"}</option>
                    {row.pmNames ? (
                      <option value="none">
                        {pmEdits[row.id] === "none" ? "Unassigned" : "→ Unassign"}
                      </option>
                    ) : null}
                    {pms.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pmEdits[row.id] === pm.id ? pmName(pm.id) : `→ ${pm.name}`}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell className={cn(dirty(row, "contractual_duration_days") && changed)}>
                  <Input
                    aria-label={`${row.unit}: contractual days`}
                    type="number"
                    className={cn(cellInput, "text-right tabular-nums")}
                    value={cell(row, "contractual_duration_days")}
                    onChange={(e) => setCell(row, "contractual_duration_days", e.target.value)}
                  />
                </TableCell>
                <TableCell className={cn(dirty(row, "duration_days") && changed)}>
                  <Input
                    aria-label={`${row.unit}: planned days`}
                    type="number"
                    className={cn(cellInput, "text-right tabular-nums")}
                    value={cell(row, "duration_days")}
                    onChange={(e) => setCell(row, "duration_days", e.target.value)}
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.progress}</TableCell>
                <TableCell className="whitespace-nowrap">{row.maxContractual}</TableCell>
              </TableRow>
            );
          })}
        </SortBody>
      </ScrollTable>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
        <span className="text-sm font-medium">
          {changeCount === 0
            ? "No changes yet"
            : `${changeCount} change${changeCount === 1 ? "" : "s"} not saved`}
        </span>
        <Input
          aria-label="Note for these changes"
          placeholder="Note for these changes (required)"
          className="max-w-md flex-1 bg-background"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <Button
          type="button"
          disabled={isPending || changeCount === 0 || note.trim().length < 3}
          onClick={save}
        >
          {isPending ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isPending || changeCount === 0}
          onClick={discard}
        >
          Discard
        </Button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { exportCases } from "../actions";
import type { CaseListRow } from "../queries";
import { EXPORT_COLUMNS, EXPORT_STANDARD, exportGrid, pickExportColumns } from "../export-columns";

const REMEMBER = "cases_export_columns";

function remembered(): string[] {
  try {
    const saved = window.localStorage.getItem(REMEMBER);
    const keys = saved ? saved.split(".") : [];
    return keys.length > 0 ? keys : EXPORT_STANDARD;
  } catch {
    return EXPORT_STANDARD;
  }
}

/**
 * Export the cases the filters give (all of them, not only the rows on
 * screen) as an Excel sheet, with the columns the person ticks. The choice is
 * remembered in this browser. The sheet is built here, in the browser.
 */
export function ExportCases({
  filters,
  total,
}: {
  /** The list's filters, as the address carries them. */
  filters: Record<string, string>;
  total: number;
}) {
  const [open, setOpen] = useState(false);
  const [keys, setKeys] = useState<string[]>(EXPORT_STANDARD);
  const [busy, setBusy] = useState(false);
  // cases read so far, while a long export is being put together
  const [done, setDone] = useState(0);

  function show(next: boolean) {
    if (next) setKeys(remembered());
    setOpen(next);
  }

  function toggle(key: string) {
    setKeys((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
  }

  async function download() {
    setBusy(true);
    try {
      // part after part, in the order of the list, until every case is here
      const rows: CaseListRow[] = [];
      const seen = new Set<string>();
      let expected = total;
      for (let offset = 0, turn = 0; turn < 400; turn += 1) {
        const result = await exportCases({ ...filters, offset });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        if (result.data.total !== null) expected = result.data.total;
        for (const row of result.data.rows) {
          // a case added while the export runs can shift the parts by one
          if (row.id && seen.has(row.id)) continue;
          if (row.id) seen.add(row.id);
          rows.push(row);
        }
        offset += result.data.rows.length;
        setDone(rows.length);
        if (result.data.rows.length < result.data.size) break;
      }
      const columns = pickExportColumns(keys);
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet(exportGrid(rows, columns));
      sheet["!cols"] = columns.map((c) => ({ wch: c.width }));
      sheet["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: rows.length, c: columns.length - 1 },
        }),
      };
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Cases");
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
      XLSX.writeFile(book, `Cases ${day}.xlsx`);
      try {
        window.localStorage.setItem(REMEMBER, columns.map((c) => c.key).join("."));
      } catch {
        // the choice is simply not remembered
      }
      if (rows.length < expected) {
        toast.warning(
          `Exported ${rows.length.toLocaleString("en-GB")} of ${expected.toLocaleString("en-GB")} cases: the list changed while the export ran. Export again to get them all.`,
        );
      } else {
        toast.success(`Exported ${rows.length.toLocaleString("en-GB")} cases.`);
      }
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The export could not be made.");
    } finally {
      setBusy(false);
      setDone(0);
    }
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => show(true)}>
        <Download aria-hidden className="size-4" />
        Export
      </Button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Export {total.toLocaleString("en-GB")} cases to Excel</DialogTitle>
            <DialogDescription>
              Every case the filters give, in the order of the list. Tick the columns you want; your
              choice is remembered on this computer.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            {EXPORT_COLUMNS.map((column) => (
              <label key={column.key} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={keys.includes(column.key)}
                  onCheckedChange={() => toggle(column.key)}
                />
                {column.label}
              </label>
            ))}
          </div>
          <div className="flex gap-3 text-sm">
            <button
              type="button"
              className="underline underline-offset-4"
              onClick={() => setKeys(EXPORT_STANDARD)}
            >
              Standard columns
            </button>
            <button
              type="button"
              className="underline underline-offset-4"
              onClick={() => setKeys(EXPORT_COLUMNS.map((c) => c.key))}
            >
              All
            </button>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={download} disabled={busy || keys.length === 0}>
              {busy
                ? done > 0
                  ? `Preparing… ${done.toLocaleString("en-GB")} of ${total.toLocaleString("en-GB")}`
                  : "Preparing…"
                : "Download Excel"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

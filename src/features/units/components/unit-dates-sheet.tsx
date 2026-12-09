"use client";

import { useRef, useState, useTransition } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate } from "@/lib/format";
import { setUnitDates } from "../actions";
import {
  DATES_HEADINGS,
  DATE_LABELS,
  compareDatesSheet,
  readDatesSheet,
  type UnitDatesChange,
  type UnitDatesRow,
} from "../dates";

type Preview = {
  fileName: string;
  rows: number;
  changes: UnitDatesChange[];
  added: UnitDatesChange[];
  toLegacy: UnitDatesChange[];
  bad: { unitCode: string; field: string; value: string }[];
};

const FIELDS = ["deliveryDate", "readinessDate", "handoverDate"] as const;

/** An Excel date cell (a day number), so Excel shows and sorts it as a date. */
function dateCell(iso: string) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const serial = (Date.UTC(y!, m! - 1, d!) - Date.UTC(1899, 11, 30)) / 86_400_000;
  return { t: "n" as const, v: serial, z: "dd/mm/yyyy" };
}

function names(list: { unitCode: string }[], limit = 25): string {
  const shown = list
    .slice(0, limit)
    .map((item) => item.unitCode)
    .join(", ");
  return list.length > limit ? `${shown} and ${list.length - limit} more` : shown;
}

/**
 * Download the unit dates sheet, change it in Excel, upload it. Only units
 * that differ are changed, after a preview and one note. Units with cases
 * that the sheet leaves out become legacy units, if the box stays ticked.
 */
export function UnitDatesSheet({
  rows,
  missing,
}: {
  rows: UnitDatesRow[];
  missing: { unitCode: string; cases: number }[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [markLegacy, setMarkLegacy] = useState(true);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function download() {
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([
        [...DATES_HEADINGS],
        ...rows.map((r) => [
          r.unitCode,
          r.project ?? "",
          dateCell(r.deliveryDate),
          dateCell(r.readinessDate),
          dateCell(r.handoverDate),
          r.legacy ? "Yes" : "",
          r.cases ?? 0,
        ]),
      ]);
      sheet["!cols"] = [
        { wch: 18 },
        { wch: 26 },
        { wch: 24 },
        { wch: 16 },
        { wch: 16 },
        { wch: 12 },
        { wch: 8 },
      ];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Unit dates");
      XLSX.writeFile(book, "unit-dates.xlsx");
    } catch {
      toast.error("The sheet could not be made.");
    } finally {
      setBusy(false);
    }
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer());
      const sheet = book.Sheets[book.SheetNames[0] ?? ""];
      if (!sheet) throw new Error("The file has no sheet.");
      // range 0 = start at column A (SheetJS otherwise starts at the first used column)
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", range: 0 });
      const read = readDatesSheet(grid);
      if (read.problem) {
        toast.error(read.problem);
        return;
      }
      if (read.rows.length === 0 && read.bad.length === 0) {
        toast.error("The sheet has no units.");
        return;
      }
      setMarkLegacy(true);
      setPreview({
        fileName: file.name,
        rows: read.rows.length,
        bad: read.bad,
        ...compareDatesSheet(rows, missing, read.rows),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That file could not be read.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const toSend = preview
    ? [...preview.changes, ...preview.added, ...(markLegacy ? preview.toLegacy : [])]
    : [];

  function apply() {
    if (!preview || toSend.length === 0) return;
    startTransition(async () => {
      const result = await setUnitDates({
        rows: toSend.map((c) => ({
          unitCode: c.unitCode,
          deliveryDate: c.deliveryDate,
          readinessDate: c.readinessDate,
          handoverDate: c.handoverDate,
          legacy: c.legacy,
        })),
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { units, added, legacy, casesSet } = result.data;
      toast.success(
        `${units} unit${units === 1 ? "" : "s"} updated` +
          (added ? `, ${added} added` : "") +
          (legacy ? `, ${legacy} marked legacy` : "") +
          (casesSet ? `; After / Before Delivery filled on ${casesSet} cases` : "") +
          ".",
      );
      setPreview(null);
      setNote("");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={download} disabled={busy}>
          <Download className="mr-1 h-4 w-4" />
          Download the sheet ({rows.length.toLocaleString("en-GB")} units)
        </Button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(event) => void choose(event.target.files?.[0])}
        />
        <Button onClick={() => input.current?.click()} disabled={busy || isPending}>
          <Upload className="mr-1 h-4 w-4" />
          Upload the changed sheet
        </Button>
      </div>

      {preview ? (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="text-sm">
            <span className="font-medium">{preview.fileName}</span>:{" "}
            {preview.rows.toLocaleString("en-GB")} units read.{" "}
            {preview.changes.length.toLocaleString("en-GB")} would change,{" "}
            {preview.added.length.toLocaleString("en-GB")} would be added. Units equal to what the
            tool already has are left alone.
          </p>
          {preview.bad.length > 0 ? (
            <p className="text-sm text-destructive">
              Not dates, so these units are skipped:{" "}
              {preview.bad
                .slice(0, 10)
                .map((b) => `${b.unitCode} (${b.field}: ${b.value})`)
                .join("; ")}
              {preview.bad.length > 10 ? ` and ${preview.bad.length - 10} more` : ""}.
            </p>
          ) : null}
          {preview.added.length > 0 ? (
            <p className="text-sm">New units, added to the list: {names(preview.added)}.</p>
          ) : null}
          {preview.toLegacy.length > 0 ? (
            <label className="flex items-start gap-2 rounded-md border bg-amber-50 p-3 text-sm text-amber-950">
              <input
                type="checkbox"
                className="mt-1"
                checked={markLegacy}
                onChange={(event) => setMarkLegacy(event.target.checked)}
              />
              <span>
                <span className="font-medium">
                  Mark {preview.toLegacy.length.toLocaleString("en-GB")} unit
                  {preview.toLegacy.length === 1 ? "" : "s"} as legacy (already delivered).
                </span>{" "}
                They have cases and are not in this sheet: {names(preview.toLegacy)}.
                {preview.toLegacy.length > 100
                  ? " That is a lot: if you uploaded only part of the list, untick this box."
                  : ""}
              </span>
            </label>
          ) : null}
          {preview.changes.length > 0 ? (
            <>
              <div className="max-h-80 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Unit</TableHead>
                      {FIELDS.map((field) => (
                        <TableHead key={field}>{DATE_LABELS[field]}</TableHead>
                      ))}
                      <TableHead>Legacy unit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <SortBody>
                    {preview.changes.slice(0, 200).map((c) => (
                      <TableRow key={c.unitCode}>
                        <TableCell className="font-medium">{c.unitCode}</TableCell>
                        {FIELDS.map((field) => (
                          <TableCell key={field} className="whitespace-nowrap">
                            {c[field] === undefined ? (
                              <span className="text-muted-foreground">
                                {formatDate(c.was?.[field] || null)}
                              </span>
                            ) : (
                              <>
                                {c[field] ? formatDate(c[field]) : "cleared"}
                                <span className="block text-xs text-muted-foreground">
                                  was: {formatDate(c.was?.[field] || null)}
                                </span>
                              </>
                            )}
                          </TableCell>
                        ))}
                        <TableCell>
                          {c.legacy ? "Yes" : "—"}
                          {c.was && c.was.legacy !== c.legacy ? (
                            <span className="block text-xs text-muted-foreground">
                              was: {c.was.legacy ? "Yes" : "—"}
                            </span>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </SortBody>
                </Table>
              </div>
              {preview.changes.length > 200 ? (
                <p className="text-xs text-muted-foreground">Showing the first 200.</p>
              ) : null}
            </>
          ) : null}
          {toSend.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Note for this upload"
                placeholder="Note for this upload (required)"
                className="max-w-md"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
              <Button onClick={apply} disabled={isPending || note.trim().length < 3}>
                {isPending
                  ? "Applying…"
                  : `Apply to ${toSend.length.toLocaleString("en-GB")} unit${toSend.length === 1 ? "" : "s"}`}
              </Button>
              <Button variant="outline" onClick={() => setPreview(null)} disabled={isPending}>
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="text-sm text-muted-foreground">Nothing to change.</p>
              <Button variant="outline" size="sm" onClick={() => setPreview(null)}>
                Close
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

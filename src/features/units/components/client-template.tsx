"use client";

import { useRef, useState, useTransition } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { setUnitClients } from "../actions";
import {
  TEMPLATE_HEADINGS,
  compareTemplate,
  readTemplate,
  type ClientChange,
  type ClientRow,
} from "../clients";

type Preview = {
  fileName: string;
  changes: ClientChange[];
  unknown: string[];
  invalid: { unitCode: string; emails: string[] }[];
};

/**
 * Download the client template, fill it in Excel, upload it. Only rows that
 * differ from what the tool shows are changed, after a preview and one note.
 */
export function ClientTemplate({ rows }: { rows: ClientRow[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function download() {
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([
        [...TEMPLATE_HEADINGS],
        ...rows.map((r) => [r.unitCode, r.clientName, r.clientEmails]),
      ]);
      sheet["!cols"] = [{ wch: 18 }, { wch: 40 }, { wch: 50 }];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Clients");
      XLSX.writeFile(book, "unit-clients-template.xlsx");
    } catch {
      toast.error("The template could not be made.");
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
      const read = readTemplate(grid);
      if (read.problem) {
        toast.error(read.problem);
        return;
      }
      setPreview({ fileName: file.name, ...compareTemplate(rows, read.rows) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That file could not be read.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function apply() {
    if (!preview) return;
    startTransition(async () => {
      const result = await setUnitClients({
        rows: preview.changes.map((c) => ({
          unitCode: c.unitCode,
          clientName: c.clientName,
          clientEmails: c.clientEmails,
        })),
        note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${result.data.units} units updated, on ${result.data.cases} cases.`);
      setPreview(null);
      setNote("");
    });
  }

  const blocked = preview ? preview.unknown.length + preview.invalid.length : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={download} disabled={busy}>
          <Download className="mr-1 h-4 w-4" />
          Download the template ({rows.length.toLocaleString("en-GB")} units)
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
          Upload the filled template
        </Button>
      </div>

      {preview ? (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="text-sm">
            <span className="font-medium">{preview.fileName}</span>:{" "}
            {preview.changes.length.toLocaleString("en-GB")} unit
            {preview.changes.length === 1 ? "" : "s"} would change. Rows equal to what the tool
            already shows are left alone.
          </p>
          {preview.unknown.length > 0 ? (
            <p className="text-sm text-destructive">
              Not in the Units list, so skipped: {preview.unknown.slice(0, 15).join(", ")}
              {preview.unknown.length > 15 ? ` and ${preview.unknown.length - 15} more` : ""}.
            </p>
          ) : null}
          {preview.invalid.length > 0 ? (
            <p className="text-sm text-destructive">
              Not email addresses, so skipped:{" "}
              {preview.invalid
                .slice(0, 10)
                .map((i) => `${i.unitCode} (${i.emails.join(", ")})`)
                .join("; ")}
              {preview.invalid.length > 10 ? ` and ${preview.invalid.length - 10} more` : ""}.
            </p>
          ) : null}
          {preview.changes.length > 0 ? (
            <>
              <div className="max-h-80 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Unit</TableHead>
                      <TableHead>Client name</TableHead>
                      <TableHead>Client emails</TableHead>
                    </TableRow>
                  </TableHeader>
                  <SortBody>
                    {preview.changes.slice(0, 200).map((c) => (
                      <TableRow key={c.unitCode}>
                        <TableCell className="font-medium">{c.unitCode}</TableCell>
                        <TableCell className="whitespace-normal">
                          {c.clientName || "—"}
                          {c.was.clientName !== c.clientName ? (
                            <span className="block text-xs text-muted-foreground">
                              was: {c.was.clientName || "—"}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          {c.clientEmails || "—"}
                          {c.was.clientEmails !== c.clientEmails ? (
                            <span className="block text-xs text-muted-foreground">
                              was: {c.was.clientEmails || "—"}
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
                    : `Apply ${preview.changes.length} change${preview.changes.length === 1 ? "" : "s"}`}
                </Button>
                <Button variant="outline" onClick={() => setPreview(null)} disabled={isPending}>
                  Cancel
                </Button>
              </div>
              {blocked > 0 ? (
                <p className="text-xs text-muted-foreground">
                  The {blocked} skipped row{blocked === 1 ? "" : "s"} above will not be applied.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

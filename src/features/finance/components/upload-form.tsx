"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatEgp } from "@/lib/format";
import { importFinance } from "../actions";
import {
  FinanceFileError,
  asOfFromFileName,
  parseGs,
  parseRe,
  pickSheet,
  type ParsedFinance,
} from "../parse";

const SYSTEM_NAMES = { GS: "Gouna Services", RE: "OD Real Estate" } as const;

/**
 * Drop a finance workbook, see what it holds, then import. The workbook is read
 * here in the browser; the Excel library loads only when a file is chosen.
 */
export function FinanceUploadForm() {
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedFinance | null>(null);
  const [asOf, setAsOf] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function read(file: File) {
    setParsed(null);
    setProblem(null);
    setFileName(file.name);
    setAsOf(asOfFromFileName(file.name) ?? "");
    setReading(true);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const pick = pickSheet(workbook.SheetNames);
      if (!pick) {
        throw new FinanceFileError(
          'This workbook has neither a "GS Deferred" tab nor an "E.WORK" tab.',
        );
      }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[pick.name]!, {
        header: 1,
        raw: true,
        defval: null,
      });
      setParsed(pick.system === "GS" ? parseGs(rows, pick.name) : parseRe(rows, pick.name));
    } catch (err) {
      setProblem(
        err instanceof FinanceFileError ? err.message : "The file could not be read as Excel.",
      );
    } finally {
      setReading(false);
    }
  }

  function submit() {
    if (!parsed) return;
    startTransition(async () => {
      const result = await importFinance({
        system: parsed.system,
        fileName,
        asOf,
        lines: parsed.lines,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${fileName} imported.`);
      setParsed(null);
      setFileName("");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="finance-file">Finance workbook (.xlsx)</Label>
        <Input
          id="finance-file"
          type="file"
          accept=".xlsx,.xlsm,.xls"
          className="max-w-md"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void read(file);
          }}
        />
        <p className="text-xs text-muted-foreground">
          &ldquo;AD Deferred as of …&rdquo; (Gouna Services) or &ldquo;Extra Work Deferred revenue
          analysis as of …&rdquo; (OD Real Estate), exactly as finance sends them.
        </p>
      </div>
      {reading ? <p className="text-sm text-muted-foreground">Reading the file…</p> : null}
      {problem ? <p className="text-sm text-destructive">{problem}</p> : null}
      {parsed ? (
        <div className="flex flex-col gap-4 rounded-lg border p-4">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Finance system</dt>
              <dd className="text-sm">{SYSTEM_NAMES[parsed.system]}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {parsed.system === "GS" ? "Invoices" : "Quotations"}
              </dt>
              <dd className="text-sm tabular-nums">
                {parsed.lines.length.toLocaleString("en-GB")} ({parsed.open.toLocaleString("en-GB")}{" "}
                open)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Still deferred (incl. VAT)</dt>
              <dd className="text-sm tabular-nums">EGP {formatEgp(parsed.totalRemaining)}</dd>
            </div>
            {parsed.pocMonth ? (
              <div>
                <dt className="text-xs text-muted-foreground">Finance POC month</dt>
                <dd className="text-sm">{formatDate(parsed.pocMonth)}</dd>
              </div>
            ) : null}
          </dl>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="finance-as-of">As of</Label>
              <Input
                id="finance-as-of"
                type="date"
                value={asOf}
                onChange={(event) => setAsOf(event.target.value)}
                className="w-44"
              />
            </div>
            <Button onClick={submit} disabled={isPending || !asOf}>
              {isPending ? "Importing…" : "Import"}
            </Button>
            <Button variant="outline" onClick={() => setParsed(null)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

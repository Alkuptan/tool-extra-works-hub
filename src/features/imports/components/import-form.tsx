"use client";

import Link from "@/components/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/native-select";
import { formatDate } from "@/lib/format";
import { beginImport, finishImport, importChunk, previewImport } from "../actions";
import {
  REPORT_TYPE_LABELS,
  ReportError,
  parseReport,
  previewKeys,
  type FinanceSystem,
  type ParsedReport,
} from "../parse";
import { IMPORT_CHUNK_ROWS, type ImportCounts, type ImportPreview } from "../schema";

const SYSTEM_LABELS: Record<FinanceSystem, string> = { GS: "Gouna Services", RE: "OD Real Estate" };
const MAX_FILE_BYTES = 40 * 1024 * 1024;

type Stage =
  | { name: "idle" }
  | { name: "ready"; fileName: string; report: ParsedReport }
  | {
      name: "previewed";
      fileName: string;
      report: ParsedReport;
      system: FinanceSystem;
      preview: ImportPreview;
    }
  | { name: "running"; done: number; total: number }
  | { name: "done"; counts: ImportCounts; fileName: string };

/**
 * Drop a downloaded iGouna report, check what it will do, confirm.
 * The file is read in the browser; only its rows travel to the server, in
 * chunks, and the database applies the matching rules.
 */
export function ImportForm() {
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [system, setSystem] = useState<FinanceSystem | "">("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That file is too large to be an iGouna report.");
      return;
    }
    try {
      const report = parseReport(await file.text());
      setSystem(report.financeSystem ?? "");
      setStage({ name: "ready", fileName: file.name, report });
    } catch (error) {
      toast.error(error instanceof ReportError ? error.message : "That file could not be read.");
      setStage({ name: "idle" });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  async function check() {
    if (stage.name !== "ready" || !system) return;
    setBusy(true);
    const result = await previewImport({
      reportType: stage.report.reportType,
      financeSystem: system,
      keys: previewKeys(stage.report),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setStage({ ...stage, name: "previewed", system, preview: result.data });
  }

  async function run() {
    if (stage.name !== "previewed") return;
    const { report, fileName } = stage;
    setBusy(true);
    const begun = await beginImport({
      fileName,
      reportType: report.reportType,
      financeSystem: stage.system,
    });
    if (!begun.ok) {
      setBusy(false);
      toast.error(begun.error);
      return;
    }
    const counts: ImportCounts = { added: 0, changed: 0, unchanged: 0, rejected: 0, kept: 0 };
    for (let start = 0; start < report.rows.length; start += IMPORT_CHUNK_ROWS) {
      setStage({ name: "running", done: start, total: report.rows.length });
      const result = await importChunk({
        batchId: begun.data.batchId,
        reportType: report.reportType,
        rows: report.rows.slice(start, start + IMPORT_CHUNK_ROWS),
      });
      if (!result.ok) {
        // Rows already sent are saved; sending the same file again is safe
        // and picks up where this stopped.
        setBusy(false);
        setStage({ name: "idle" });
        toast.error(
          `Stopped after ${start} rows: ${result.error} Upload the same file again to continue.`,
        );
        return;
      }
      counts.added += result.data.added;
      counts.changed += result.data.changed;
      counts.unchanged += result.data.unchanged;
      counts.rejected += result.data.rejected;
      counts.kept = (counts.kept ?? 0) + (result.data.kept ?? 0);
    }
    const finished = await finishImport({ batchId: begun.data.batchId });
    if (finished.ok) counts.autoAssigned = finished.data.autoAssigned;
    setBusy(false);
    setStage({ name: "done", counts, fileName });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="import-file">iGouna report (.xls)</Label>
        <input
          id="import-file"
          ref={input}
          type="file"
          accept=".xls,.html,.htm"
          disabled={busy}
          onChange={(event) => choose(event.target.files?.[0])}
          className="text-sm file:mr-3 file:rounded-md file:border file:bg-secondary file:px-3 file:py-1.5 file:text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Invoice Detail (MnInvDtlXrkRptN), Invoice Summary (MnInvSmXrkRpt) or Agreement Report
          (MnAgrXrkRpt), exactly as downloaded.
        </p>
      </div>

      {stage.name === "ready" || stage.name === "previewed" ? (
        <div className="flex flex-col gap-4 rounded-md border p-4">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">File</dt>
              <dd className="break-all">{stage.fileName}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Report</dt>
              <dd>{REPORT_TYPE_LABELS[stage.report.reportType]}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Rows</dt>
              <dd className="tabular-nums">{stage.report.rows.length.toLocaleString("en-GB")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Dates</dt>
              <dd>
                {formatDate(stage.report.dateFrom)} – {formatDate(stage.report.dateTo)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 sm:w-72">
            <Label htmlFor="import-system">Finance system</Label>
            <NativeSelect
              id="import-system"
              value={system}
              disabled={busy || stage.report.financeSystem !== null || stage.name === "previewed"}
              onChange={(event) => setSystem(event.target.value as FinanceSystem | "")}
            >
              <option value="">— choose —</option>
              <option value="GS">{SYSTEM_LABELS.GS}</option>
              <option value="RE">{SYSTEM_LABELS.RE}</option>
            </NativeSelect>
            <p className="text-xs text-muted-foreground">
              {stage.report.financeSystem
                ? "Read from the file's header."
                : "This report does not say which system it is from. Choose it; the file is checked against that system before anything is saved."}
            </p>
          </div>

          {stage.name === "ready" ? (
            <div>
              <Button onClick={check} disabled={busy || !system}>
                {busy ? "Checking…" : "Check the file"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm">
                <span className="font-medium tabular-nums">
                  {stage.preview.new.toLocaleString("en-GB")}
                </span>{" "}
                new and{" "}
                <span className="font-medium tabular-nums">
                  {stage.preview.existing.toLocaleString("en-GB")}
                </span>{" "}
                already in the register for {SYSTEM_LABELS[stage.system]}. Existing rows are updated
                only where iGouna&apos;s figures changed; anything typed in the tool is left alone.
              </p>
              <div className="flex gap-2">
                <Button onClick={run} disabled={busy}>
                  Import
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setStage({ name: "idle" })}
                  disabled={busy}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {stage.name === "running" ? (
        <p className="text-sm">
          Importing… {stage.done.toLocaleString("en-GB")} of {stage.total.toLocaleString("en-GB")}{" "}
          rows. Keep this page open.
        </p>
      ) : null}

      {stage.name === "done" ? (
        <div className="flex flex-col gap-3 rounded-md border p-4 text-sm">
          <p className="font-medium">{stage.fileName} imported.</p>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(["added", "changed", "unchanged", "rejected"] as const).map((key) => (
              <div key={key}>
                <dt className="text-xs text-muted-foreground capitalize">{key}</dt>
                <dd className="tabular-nums">{stage.counts[key].toLocaleString("en-GB")}</dd>
              </div>
            ))}
          </dl>
          <p>
            {(stage.counts.autoAssigned ?? 0) > 0 ? (
              <>
                {stage.counts.autoAssigned} new case{stage.counts.autoAssigned === 1 ? "" : "s"} on
                a unit with a running case went to the PMs of that case.{" "}
              </>
            ) : null}
            {stage.counts.added > (stage.counts.autoAssigned ?? 0) ? (
              <>
                New works invoices with no PM are waiting in{" "}
                <Link href="/cases?status=unassigned" className="underline underline-offset-4">
                  All cases, Unassigned
                </Link>
                : each shows the team of its zone, whose leader can assign it.{" "}
              </>
            ) : null}
            {(stage.counts.kept ?? 0) > 0 ? (
              <>
                {stage.counts.kept} value{stage.counts.kept === 1 ? "" : "s"} changed by hand were
                kept although the file differs: see the{" "}
                <Link href="/import/history" className="underline underline-offset-4">
                  import history
                </Link>
                .{" "}
              </>
            ) : null}
            {stage.counts.rejected > 0 ? (
              <>
                Rejected rows and their reasons are in the{" "}
                <Link href="/import/history" className="underline underline-offset-4">
                  import history
                </Link>
                .
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}

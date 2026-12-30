"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Save } from "lucide-react";
import { toast } from "sonner";
import Link from "@/components/link";
import { useGrowingRows } from "@/components/grow-rows";
import { NativeSelect } from "@/components/native-select";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatEgp, formatProgress } from "@/lib/format";
import { cellSortValue } from "@/lib/sort";
import { cn } from "@/lib/utils";
import {
  contractorInvoiceLines,
  removeInvoiceReview,
  saveInvoiceReview,
  savedInvoiceReview,
} from "../actions";
import {
  CHECK_LABELS,
  CONTRACTOR_LABELS,
  approveAtPm,
  approvedOfKept,
  filesToKeep,
  sameLineTwice,
  approvedFigures,
  approvedTotal,
  keysToAsk,
  reviewRows,
  summarize,
  whatIfTotals,
  type Approved,
  type FileSummary,
  type InvoiceFile,
  type ReviewRow,
} from "../match";
import { readInvoiceFile, type Contractor, type ReadFile, type System, type Tab } from "../parse";
import type { SavedInvoice } from "../queries";
import { reviewWorkbook } from "../sheet";
import { SavedMonths } from "./saved-months";

type View = "listed" | "moved" | "contractor_ahead" | "pm_ahead" | "missing";

const VIEWS: [View, string][] = [
  ["moved", "Moved this month"],
  ["contractor_ahead", "Contractor ahead of PM"],
  ["pm_ahead", "PM ahead of contractor"],
  ["listed", "All listed"],
  ["missing", "Not found in the tool"],
];

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const count = (value: number) => value.toLocaleString("en-GB");
const text = (value: string | null) => cellSortValue(value ?? "");

/** Reads a workbook in the browser: every tab as rows of cells from column A. */
async function readWorkbook(file: File): Promise<ReadFile> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const tabs: Tab[] = book.SheetNames.map((name, index) => {
    const sheet = book.Sheets[name];
    const used = sheet?.["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]) : null;
    return {
      name,
      hidden: Boolean(book.Workbook?.Sheets?.[index]?.Hidden),
      // from column A whatever the first used column is; at most 20,000 rows of a tab
      rows: used
        ? (XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            raw: true,
            defval: null,
            range: { s: { r: 0, c: 0 }, e: { r: Math.min(used.e.r, 20000), c: used.e.c } },
          }) as unknown[][])
        : [],
    };
  });
  return readInvoiceFile(file.name, tabs);
}

/**
 * The admin's review of the contractors' invoices (plan 075): the files are
 * read here in the browser, the tool is asked for the agreements of their
 * serials, and each line is set against the PM's progress with the revenue
 * worked out on it. The files are not kept; the admin may save the month's
 * lines with the totals approved (plan 079) and open them again.
 */
type Ready = ReadFile & { contractor: Contractor; system: System };
const isReady = (file: ReadFile): file is Ready =>
  file.lines.length > 0 && file.contractor !== null && file.system !== null;

export function InvoiceReview({
  defaultMonth,
  saved,
}: {
  defaultMonth: string;
  saved: SavedInvoice[];
}) {
  const [month, setMonth] = useState(defaultMonth);
  const [files, setFiles] = useState<ReadFile[]>([]);
  const [busy, setBusy] = useState<"" | "reading" | "asking" | "saving" | "opening">("");
  // the files as they were reviewed: what a save keeps
  const [asked, setAsked] = useState<InvoiceFile[]>([]);
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [summary, setSummary] = useState<FileSummary[]>([]);
  const [reviewed, setReviewed] = useState("");
  const [view, setView] = useState<View>("moved");
  const [only, setOnly] = useState("");
  // what-if: the total the admin would approve for a line; kept on this screen only
  const [approved, setApproved] = useState<Approved>({});

  const ready = files.filter(isReady);
  const waiting = files.some((file) => file.lines.length > 0 && file.system === null);
  const label = monthName.format(new Date(`${month}T00:00:00Z`));
  const otherMonth = files
    .flatMap((file) => file.tabs)
    .filter((tab) => tab.periodEnd && tab.periodEnd.slice(0, 7) !== month.slice(0, 7));

  async function choose(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy("reading");
    try {
      const read: ReadFile[] = [];
      for (const file of [...list].slice(0, 8)) read.push(await readWorkbook(file));
      // a file chosen again replaces its earlier reading
      const names = new Set(read.map((file) => file.name));
      setFiles((now) => [...now.filter((file) => !names.has(file.name)), ...read]);
      setRows(null);
      const ends = read.flatMap((file) => file.tabs.flatMap((tab) => tab.periodEnd ?? []));
      if (ends.length > 0) setMonth(`${ends[0].slice(0, 7)}-01`);
      const empty = read.filter((file) => file.lines.length === 0);
      if (empty.length > 0) {
        toast.error(
          `No statement of quotations was found in ${empty.map((f) => f.name).join(", ")}.`,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The file could not be read.");
    } finally {
      setBusy("");
    }
  }

  function change(name: string, patch: Partial<Pick<ReadFile, "contractor" | "system">>) {
    setFiles((now) => now.map((file) => (file.name === name ? { ...file, ...patch } : file)));
    setRows(null);
  }

  /** Reviews the files on screen, or a saved month just opened (with its approved totals). */
  async function review(opened?: { files: ReadFile[]; month: string; restore: Approved }) {
    const forMonth = opened?.month ?? month;
    const asked: InvoiceFile[] = (opened ? opened.files.filter(isReady) : ready).map((file) => ({
      name: file.name,
      contractor: file.contractor,
      system: file.system,
      lines: file.lines,
      linesRead: file.linesRead,
    }));
    const keys = keysToAsk(asked);
    if (keys.length === 0) {
      toast.error("Every line of these files is at 100% and did not move: nothing to review.");
      return;
    }
    setBusy("asking");
    try {
      const result = await contractorInvoiceLines({ month: forMonth, keys });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const made = reviewRows(asked, result.data);
      setRows(made);
      setAsked(asked);
      setApproved(opened?.restore ?? {});
      setSummary(summarize(asked, made));
      setReviewed(monthName.format(new Date(`${forMonth}T00:00:00Z`)));
      setOnly("");
    } catch {
      toast.error("The review could not be made. Try again.");
    } finally {
      setBusy("");
    }
  }

  /** Keeps the month: a file at a time, so a long invoice stays a small request. */
  async function save() {
    if (!rows || asked.length === 0) return;
    const twice = sameLineTwice(asked);
    if (twice) {
      toast.error(
        `${twice}, for the same contractor and system: it would be counted twice. Remove one of the two files and review again.`,
      );
      return;
    }
    const has = new Set(
      saved.filter((row) => row.month === month).map((row) => `${row.system}|${row.contractor}`),
    );
    const replaced = new Set(
      asked.map((file) => `${file.system}|${file.contractor}`).filter((key) => has.has(key)),
    ).size;
    if (
      replaced > 0 &&
      !window.confirm(
        `${reviewed} already has ${replaced === 1 ? "an invoice" : `${replaced} invoices`} saved for the same contractor and system. Replace ${replaced === 1 ? "it" : "them"} with what is on screen?`,
      )
    ) {
      return;
    }
    setBusy("saving");
    try {
      for (const file of filesToKeep(asked, rows, approved)) {
        const result = await saveInvoiceReview({ month, files: [file] });
        if (!result.ok) {
          toast.error(`${file.name}: ${result.error}`);
          return;
        }
      }
      toast.success(
        `Saved for ${reviewed}: ${asked.length === 1 ? "1 invoice" : `${asked.length} invoices`}, with the totals you approved.`,
      );
    } catch {
      toast.error("The month could not be saved. Try again.");
    } finally {
      setBusy("");
    }
  }

  /** Opens a saved month: its lines come back without the files, and are set against the tool as it is now. */
  async function open(savedMonth: string) {
    setBusy("opening");
    try {
      const result = await savedInvoiceReview({ month: savedMonth });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.length === 0) {
        toast.error("Nothing is saved for that month any more.");
        return;
      }
      const opened: ReadFile[] = result.data.map((file) => ({
        name: file.name,
        contractor: file.contractor,
        system: file.system,
        tabs: [],
        skipped: [],
        lines: file.lines,
        linesRead: file.linesRead,
        saved: true,
      }));
      setFiles(opened);
      setMonth(savedMonth);
      setRows(null);
      setView("moved");
      await review({ files: opened, month: savedMonth, restore: approvedOfKept(result.data) });
    } catch {
      toast.error("The saved month could not be opened. Try again.");
    } finally {
      setBusy("");
    }
  }

  async function remove(savedMonth: string) {
    setBusy("saving");
    try {
      const result = await removeInvoiceReview({ month: savedMonth });
      if (!result.ok) toast.error(result.error);
      else toast.success("Removed from the saved months.");
    } catch {
      toast.error("It could not be removed. Try again.");
    } finally {
      setBusy("");
    }
  }

  async function download() {
    if (!rows) return;
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.utils.book_new();
      for (const made of reviewWorkbook(reviewed, summary, rows, approved)) {
        const sheet = XLSX.utils.aoa_to_sheet(made.grid);
        for (let r = made.from; r < made.grid.length; r++) {
          for (const [columns, format] of [
            [made.percent, "0.0%"],
            [made.money, "#,##0"],
          ] as const) {
            for (const c of columns) {
              const cell = sheet[XLSX.utils.encode_cell({ r, c })];
              if (cell && cell.t === "n") cell.z = format;
            }
          }
        }
        sheet["!cols"] = made.widths.map((wch) => ({ wch }));
        XLSX.utils.book_append_sheet(book, sheet, made.name);
      }
      XLSX.writeFile(book, `Contractor invoices review ${month.slice(0, 7)}.xlsx`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The workbook could not be made.");
    }
  }

  const inView = useMemo(() => {
    const list = (rows ?? []).filter((row) => !only || row.file === only);
    if (view === "missing") return list.filter((row) => !row.found);
    const found = list.filter((row) => row.found);
    if (view === "moved") return found.filter((row) => row.moved);
    if (view === "listed") return found;
    return found.filter((row) => row.check === view);
  }, [rows, view, only]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>1. The invoice files</CardTitle>
          <CardDescription>
            Choose the Excel files the Red Sea contractors sent for the month (Golf and Marina,
            Gouna Services and OD Real Estate). They are read on this computer and are not saved in
            the tool.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <Label htmlFor="invoice-files">Invoice files</Label>
              <Input
                id="invoice-files"
                type="file"
                multiple
                accept=".xlsx,.xlsm,.xls"
                disabled={busy !== ""}
                onChange={(event) => {
                  void choose(event.target.files);
                  event.target.value = "";
                }}
                className="w-80"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="invoice-month">Month of the invoices</Label>
              <Input
                id="invoice-month"
                type="month"
                value={month.slice(0, 7)}
                onChange={(event) => {
                  if (event.target.value) {
                    setMonth(`${event.target.value}-01`);
                    setRows(null);
                  }
                }}
                className="w-44"
              />
            </div>
            <Button
              onClick={() => void review()}
              disabled={busy !== "" || ready.length === 0 || waiting}
            >
              <FileSpreadsheet aria-hidden className="size-4" />
              {busy === "reading" ? "Reading…" : busy === "asking" ? "Reviewing…" : "Review"}
            </Button>
            {files.length > 0 ? (
              <Button
                variant="ghost"
                disabled={busy !== ""}
                onClick={() => {
                  setFiles([]);
                  setRows(null);
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>

          {files.length > 0 ? (
            <Table data-invoice-files>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Contractor</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead className="text-right">Lines read</TableHead>
                  <TableHead className="text-right">Moved</TableHead>
                  <TableHead>Tabs read / left out</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file) => (
                  <TableRow key={file.name}>
                    <TableCell className="max-w-64 truncate font-medium" title={file.name}>
                      {file.name}
                    </TableCell>
                    <TableCell>
                      {file.lines.length > 0 ? (
                        <NativeSelect
                          aria-label={`Contractor of ${file.name}`}
                          value={file.contractor ?? "golf"}
                          onChange={(event) =>
                            change(file.name, { contractor: event.target.value as Contractor })
                          }
                          className="w-40"
                        >
                          <option value="golf">{CONTRACTOR_LABELS.golf}</option>
                          <option value="marina">{CONTRACTOR_LABELS.marina}</option>
                        </NativeSelect>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      {file.lines.length > 0 ? (
                        <NativeSelect
                          aria-label={`System of ${file.name}`}
                          value={file.system ?? ""}
                          onChange={(event) =>
                            change(file.name, { system: (event.target.value || null) as System })
                          }
                          className={cn("w-44", file.system === null && "border-destructive")}
                        >
                          {file.system === null ? <option value="">Choose…</option> : null}
                          <option value="GS">Gouna Services (GS)</option>
                          <option value="OD">OD Real Estate (OD)</option>
                        </NativeSelect>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {count(file.linesRead ?? file.lines.length)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {count(file.lines.filter((line) => line.month !== 0).length)}
                    </TableCell>
                    <TableCell className="text-xs whitespace-normal text-muted-foreground">
                      {file.saved
                        ? "Opened from what was saved (the lines that moved or are not at 100%)."
                        : file.tabs.map((tab) => `${tab.name} (${count(tab.lines)})`).join(", ") ||
                          "No tab could be read."}
                      {file.skipped.length > 0
                        ? ` · Left out: ${file.skipped.map((tab) => `${tab.name} (${tab.why})`).join(", ")}`
                        : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
          {otherMonth.length > 0 ? (
            <p className="text-sm text-amber-700" data-other-month>
              {otherMonth.length === 1 ? "A tab ends" : `${otherMonth.length} tabs end`} on{" "}
              {otherMonth[0].periodEnd}, outside {label}: check the month before reviewing.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {rows ? (
        <>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>2. Summary, {reviewed}</CardTitle>
                <CardDescription>
                  Invoice value worked out = the value in the file × (contractor total − before), to
                  set against what the file claims. Contractor ahead = agreement × (contractor total
                  − PM at the month end). Revenue = the case invoice before VAT × agreement ÷ dry
                  cost of the case × progress. The progress is the PM&apos;s, from the start of{" "}
                  {reviewed} to its end; the contractor&apos;s own figure is beside it to compare.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void save()} disabled={busy !== ""}>
                  <Save aria-hidden className="size-4" />
                  {busy === "saving" ? "Saving…" : `Save for ${reviewed}`}
                </Button>
                <Button size="sm" variant="outline" onClick={download}>
                  <Download aria-hidden className="size-4" />
                  Download Excel
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table data-invoice-summary>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead className="text-right">Lines</TableHead>
                    <TableHead className="text-right">Listed</TableHead>
                    <TableHead className="text-right">Not found</TableHead>
                    <TableHead className="text-right">Moved</TableHead>
                    <TableHead className="text-right">Same</TableHead>
                    <TableHead className="text-right">Contractor ahead</TableHead>
                    <TableHead className="text-right">PM ahead</TableHead>
                    <TableHead className="text-right">Invoice value worked out</TableHead>
                    <TableHead className="text-right">Claimed in the file</TableHead>
                    <TableHead className="text-right">Contractor ahead, EGP</TableHead>
                    <TableHead className="text-right">Revenue of the month, PM progress</TableHead>
                    <TableHead className="text-right">On the contractor&apos;s progress</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.map((line, index) => (
                    <TableRow
                      key={`${line.file}-${index}`}
                      className={cn(index === summary.length - 1 && "font-semibold")}
                    >
                      <TableCell className="max-w-64 truncate" title={line.file}>
                        {line.file}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{count(line.read)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(line.listed)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(line.notFound)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{count(line.moved)}</TableCell>
                      <TableCell className="text-right tabular-nums">{count(line.same)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(line.contractorAhead)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(line.pmAhead)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(line.invoiceValue)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(line.claimed)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(line.aheadEgp)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatEgp(line.revenueMonth)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatEgp(line.claimedMonth)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Line by line</CardTitle>
              <CardDescription>
                A line of an invoice with its agreement in the tool. Lines at 100% that did not move
                are left out. Click a heading to sort.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {VIEWS.map(([key, name]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={view === key ? "default" : "outline"}
                    onClick={() => setView(key)}
                  >
                    {name}
                  </Button>
                ))}
                <NativeSelect
                  aria-label="File"
                  value={only}
                  onChange={(event) => setOnly(event.target.value)}
                  className="w-64"
                >
                  <option value="">Every file</option>
                  {ready.map((file) => (
                    <option key={file.name} value={file.name}>
                      {file.name}
                    </option>
                  ))}
                </NativeSelect>
                <span className="text-sm text-muted-foreground" data-invoice-count>
                  {count(inView.length)} {inView.length === 1 ? "line" : "lines"}
                </span>
              </div>
              {view === "missing" ? null : (
                <WhatIf
                  rows={inView}
                  approved={approved}
                  onAtPm={() => setApproved((now) => ({ ...now, ...approveAtPm(inView) }))}
                  onReset={() => setApproved({})}
                />
              )}
              <ReviewTable
                key={`${view}|${only}`}
                rows={inView}
                missing={view === "missing"}
                approved={approved}
                onApprove={(line, value) =>
                  setApproved((now) => {
                    const next = { ...now };
                    if (value === null) delete next[line];
                    else next[line] = value;
                    return next;
                  })
                }
              />
            </CardContent>
          </Card>
        </>
      ) : null}

      <SavedMonths
        saved={saved}
        busy={busy !== ""}
        onOpen={(savedMonth) => void open(savedMonth)}
        onRemove={(savedMonth) => void remove(savedMonth)}
      />
    </div>
  );
}

const CHECK_TONE: Record<string, string> = {
  contractor_ahead: "text-destructive",
  pm_ahead: "text-emerald-700",
};

/** The invoice and the revenue of the lines in view, as claimed and on the approved totals. */
function WhatIf({
  rows,
  approved,
  onAtPm,
  onReset,
}: {
  rows: ReviewRow[];
  approved: Approved;
  onAtPm: () => void;
  onReset: () => void;
}) {
  const totals = whatIfTotals(rows, approved);
  const figure = (label: string, value: number, was?: number) => (
    <div className="min-w-44">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{formatEgp(value)}</div>
      {was !== undefined && Math.abs(value - was) >= 1 ? (
        <div
          className={cn(
            "text-xs tabular-nums",
            value < was ? "text-emerald-700" : "text-destructive",
          )}
        >
          {value < was ? "−" : "+"}
          {formatEgp(Math.abs(value - was))} against the invoice
        </div>
      ) : null}
    </div>
  );
  return (
    <div className="flex flex-wrap items-end gap-6 rounded-md border bg-muted/30 p-3" data-what-if>
      {figure("Invoice value as claimed", totals.invoiceClaimed)}
      {figure("Invoice value as approved", totals.invoiceApproved, totals.invoiceClaimed)}
      {figure("Revenue on the approved progress", totals.revenueApproved, totals.revenueClaimed)}
      {figure("Revenue on the PM progress", totals.revenuePm)}
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onAtPm}>
            Approve at the PM progress
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onReset}
            disabled={Object.keys(approved).length === 0}
          >
            Back to the invoice
          </Button>
        </div>
        <p className="text-xs text-muted-foreground" data-what-if-count>
          Type in Approved total to try a figure. {totals.changed} changed here. Kept when you press
          Save for the month.
        </p>
      </div>
    </div>
  );
}

/** The total approved for a line, typed in points; empty or the contractor's own figure clears it. */
function ApprovedInput({
  row,
  approved,
  onApprove,
}: {
  row: ReviewRow;
  approved: Approved;
  onApprove: (line: string, value: number | null) => void;
}) {
  const now = approvedTotal(row, approved);
  const shown = String(Math.round(now * 10000) / 100);
  const commit = (typed: string) => {
    const value = Number(typed);
    if (typed.trim() === "" || !Number.isFinite(value) || value < 0 || value > 100) {
      onApprove(row.line, null);
      return;
    }
    const fraction = Math.round(value * 100) / 10000;
    onApprove(row.line, Math.abs(fraction - row.total) < 0.00005 ? null : fraction);
  };
  return (
    <Input
      key={shown}
      aria-label={`Approved total for ${row.system} ${row.serial}, percent`}
      inputMode="decimal"
      defaultValue={shown}
      onBlur={(event) => commit(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className={cn(
        "h-8 w-20 text-right tabular-nums",
        row.line in approved && "border-amber-500 bg-amber-50",
      )}
    />
  );
}

function ReviewTable({
  rows,
  missing,
  approved,
  onApprove,
}: {
  rows: ReviewRow[];
  missing: boolean;
  approved: Approved;
  onApprove: (line: string, value: number | null) => void;
}) {
  const { shown, head, footer } = useGrowingRows(rows);
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No line here.</p>;
  }
  if (missing) {
    return (
      <ScrollTable minWidth={900} footer={footer}>
        <TableHeader className={STICKY_HEAD}>
          <TableRow>
            <TableHead {...head("File", (r) => text(r.file))}>File</TableHead>
            <TableHead {...head("Serial", (r) => text(r.serial))}>Serial</TableHead>
            <TableHead {...head("Unit", (r) => text(r.unitFile))}>Unit</TableHead>
            <TableHead className="text-right" {...head("Value", (r) => r.valueFile)}>
              Value in the file
            </TableHead>
            <TableHead className="text-right" {...head("Month", (r) => r.month)}>
              This month
            </TableHead>
            <TableHead className="text-right" {...head("Total", (r) => r.total)}>
              Total
            </TableHead>
            <TableHead>Note</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="max-w-56 truncate" title={r.file}>
                {r.file}
              </TableCell>
              <TableCell className="tabular-nums">
                {r.system} {r.serial}
              </TableCell>
              <TableCell>{r.unitFile || "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{formatEgp(r.valueFile)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatProgress(r.month)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatProgress(r.total)}</TableCell>
              <TableCell className="text-xs whitespace-normal text-muted-foreground">
                {r.note}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ScrollTable>
    );
  }
  return (
    <ScrollTable minWidth={2590} footer={footer}>
      <colgroup>
        {[
          90, 110, 110, 100, 150, 120, 120, 80, 85, 85, 85, 125, 125, 85, 85, 85, 90, 125, 170, 130,
          130, 240,
        ].map((width, i) => (
          <col key={i} style={{ width: `${width}px` }} />
        ))}
      </colgroup>
      <TableHeader className={STICKY_HEAD}>
        <TableRow>
          <TableHead {...head("Serial", (r) => text(r.serial))}>Serial</TableHead>
          <TableHead {...head("Unit", (r) => text(r.unit ?? r.unitFile))}>Unit</TableHead>
          <TableHead {...head("Case", (r) => text(r.caseRef))}>Case</TableHead>
          <TableHead {...head("Quotation", (r) => r.quotation)}>Quotation</TableHead>
          <TableHead {...head("PM", (r) => text(r.pm))}>PM</TableHead>
          <TableHead className="text-right" {...head("Value", (r) => r.valueFile)}>
            Value in file
          </TableHead>
          <TableHead className="text-right" {...head("Agreement", (r) => r.agreementEgp)}>
            Agreement
          </TableHead>
          <TableHead className="text-right" {...head("Share", (r) => r.share)}>
            Share
          </TableHead>
          <TableHead className="text-right" {...head("Before", (r) => r.before)}>
            Contr. before
          </TableHead>
          <TableHead className="text-right" {...head("Month", (r) => r.month)}>
            Contr. month
          </TableHead>
          <TableHead className="text-right" {...head("Total", (r) => r.total)}>
            Contr. total
          </TableHead>
          <TableHead className="text-right" {...head("Invoice value", (r) => r.invoiceValue)}>
            Invoice value
          </TableHead>
          <TableHead className="text-right" {...head("Claimed in file", (r) => r.claim)}>
            Claimed in file
          </TableHead>
          <TableHead
            className="text-right"
            {...head("Approved", (r) => approvedTotal(r, approved))}
          >
            Approved total
          </TableHead>
          <TableHead
            className="text-right"
            {...head("Approved value", (r) => approvedFigures(r, approved).invoiceValue)}
          >
            Approved value
          </TableHead>
          <TableHead
            className="text-right"
            {...head("Approved revenue", (r) => approvedFigures(r, approved).revenue)}
          >
            Revenue (approved)
          </TableHead>
          <TableHead className="text-right" {...head("PM start", (r) => r.pmStart)}>
            PM start
          </TableHead>
          <TableHead className="text-right" {...head("PM end", (r) => r.pmEnd)}>
            PM end
          </TableHead>
          <TableHead className="text-right" {...head("PM now", (r) => r.pmNow)}>
            PM now
          </TableHead>
          <TableHead className="text-right" {...head("Difference", (r) => r.difference)}>
            Difference
          </TableHead>
          <TableHead className="text-right" {...head("Difference EGP", (r) => r.differenceEgp)}>
            Difference EGP
          </TableHead>
          <TableHead {...head("Check", (r) => r.difference)}>Check</TableHead>
          <TableHead className="text-right" {...head("Revenue", (r) => r.revenueMonth)}>
            Revenue (PM)
          </TableHead>
          <TableHead className="text-right" {...head("Claimed", (r) => r.claimedMonth)}>
            On contr. progress
          </TableHead>
          <TableHead>Note</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shown.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="tabular-nums">
              {r.system} {r.serial}
            </TableCell>
            <TableCell className="truncate" title={r.unit ?? r.unitFile}>
              {r.unit ?? (r.unitFile || "—")}
            </TableCell>
            <TableCell>
              {r.caseId ? (
                <Link href={`/cases/${r.caseId}`} className="font-medium hover:underline">
                  {r.caseRef}
                </Link>
              ) : (
                "—"
              )}
            </TableCell>
            <TableCell className="tabular-nums">{r.quotation ?? "—"}</TableCell>
            <TableCell className="truncate" title={r.pm ?? ""}>
              {r.pm ?? "—"}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatEgp(r.valueFile)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatEgp(r.agreementEgp)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.share)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.before)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.month)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.total)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatEgp(r.invoiceValue)}</TableCell>
            <TableCell
              className="text-right tabular-nums"
              title={r.claimRatio === null ? undefined : `${r.claimRatio} × the value worked out`}
            >
              {formatEgp(r.claim)}
            </TableCell>
            <TableCell className="text-right">
              {r.extra ? (
                <span className="tabular-nums">{formatProgress(approvedTotal(r, approved))}</span>
              ) : (
                <ApprovedInput row={r} approved={approved} onApprove={onApprove} />
              )}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatEgp(approvedFigures(r, approved).invoiceValue)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatEgp(approvedFigures(r, approved).revenue)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.pmStart)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.pmEnd)}</TableCell>
            <TableCell className="text-right tabular-nums">{formatProgress(r.pmNow)}</TableCell>
            <TableCell className={cn("text-right tabular-nums", CHECK_TONE[r.check])}>
              {r.difference === null
                ? "—"
                : `${r.difference > 0 ? "+" : ""}${formatProgress(r.difference)}`}
            </TableCell>
            <TableCell className={cn("text-right tabular-nums", CHECK_TONE[r.check])}>
              {formatEgp(r.differenceEgp)}
            </TableCell>
            <TableCell className={cn("truncate", CHECK_TONE[r.check])}>
              {CHECK_LABELS[r.check] || "—"}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatEgp(r.revenueMonth)}</TableCell>
            <TableCell className="text-right tabular-nums text-muted-foreground">
              {formatEgp(r.claimedMonth)}
            </TableCell>
            <TableCell className="truncate text-xs text-muted-foreground" title={r.note}>
              {r.note}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </ScrollTable>
  );
}

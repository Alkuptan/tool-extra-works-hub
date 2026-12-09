"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate } from "@/lib/format";
import { applyUnitImport, beginUnitImport, previewUnitImport, stageUnitImport } from "../actions";
import { UNIT_SOURCES, UnitFileError, parseUnitWorkbook, type ParsedUnits } from "../parse";
import { UNIT_FIELDS, UNIT_IMPORT_CHUNK, type UnitImportPreview } from "../schema";

const label = (field: string) => UNIT_FIELDS[field as keyof typeof UNIT_FIELDS]?.label ?? field;
const show = (field: string, value: string | null) =>
  value === null || value === ""
    ? "—"
    : UNIT_FIELDS[field as keyof typeof UNIT_FIELDS]?.kind === "date"
      ? formatDate(value)
      : value;

/**
 * Drop one of the three unit workbooks: it is read here in the browser, sent
 * in chunks, compared with the unit list, and applied only on confirm.
 */
export function UnitImportForm() {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedUnits | null>(null);
  const [importId, setImportId] = useState<string | null>(null);
  const [preview, setPreview] = useState<UnitImportPreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [step, setStep] = useState<"" | "reading" | "checking">("");
  const [isPending, startTransition] = useTransition();

  function reset() {
    setParsed(null);
    setImportId(null);
    setPreview(null);
    setProblem(null);
  }

  async function read(file: File) {
    reset();
    setFileName(file.name);
    setStep("reading");
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { dense: true });
      const result = parseUnitWorkbook(workbook.SheetNames, (name) => {
        const sheet = workbook.Sheets[name]!;
        const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1");
        // Count columns from A (SheetJS otherwise starts at the first used one).
        range.s.c = 0;
        range.s.r = 0;
        return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          raw: true,
          defval: null,
          range,
        });
      });
      if (result.rows.length === 0) throw new UnitFileError("The file has no units.");
      setParsed(result);

      setStep("checking");
      const begun = await beginUnitImport({ source: result.source, fileName: file.name });
      if (!begun.ok) throw new UnitFileError(begun.error);
      for (let start = 0; start < result.rows.length; start += UNIT_IMPORT_CHUNK) {
        const staged = await stageUnitImport({
          importId: begun.data.importId,
          rows: result.rows.slice(start, start + UNIT_IMPORT_CHUNK),
        });
        if (!staged.ok) throw new UnitFileError(staged.error);
      }
      const checked = await previewUnitImport({ importId: begun.data.importId });
      if (!checked.ok) throw new UnitFileError(checked.error);
      setImportId(begun.data.importId);
      setPreview(checked.data);
    } catch (err) {
      setParsed(null);
      setProblem(
        err instanceof UnitFileError ? err.message : "The file could not be read as Excel.",
      );
    } finally {
      setStep("");
    }
  }

  function apply() {
    if (!importId) return;
    startTransition(async () => {
      const result = await applyUnitImport({ importId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${fileName} applied to the unit list.`);
      reset();
      setFileName("");
      router.refresh();
    });
  }

  const nothing =
    preview &&
    preview.units_added === 0 &&
    preview.values_changed === 0 &&
    preview.values_kept === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="unit-file">Workbook</Label>
        <Input
          id="unit-file"
          type="file"
          accept=".xlsx,.xlsm,.xls"
          className="max-w-md"
          disabled={step !== "" || isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
            e.target.value = "";
          }}
        />
        <p className="text-xs text-muted-foreground">
          Any of the three: All Sales, the Client Relations handovers file, or Ready Units. The tool
          recognises which one it is.
        </p>
      </div>

      {step === "reading" ? <p className="text-sm">Reading {fileName}…</p> : null}
      {step === "checking" ? (
        <p className="text-sm">Comparing {fileName} with the unit list…</p>
      ) : null}
      {problem ? <p className="text-sm text-destructive">{problem}</p> : null}

      {parsed && preview ? (
        <div className="space-y-4 rounded-lg border p-4">
          <div>
            <p className="font-medium">
              {UNIT_SOURCES[parsed.source]} — {fileName}
            </p>
            <p className="text-sm text-muted-foreground">
              {parsed.rows.length.toLocaleString("en-GB")} units read from{" "}
              {parsed.tabs.map((t) => `"${t}"`).join(", ")}
              {parsed.repeated > 0
                ? `; ${parsed.repeated} repeated rows (one kept for each unit)`
                : ""}
              .
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            <Stat label="Units added" value={preview.units_added} />
            <Stat label="Units changed" value={preview.units_changed} />
            <Stat label="Values changed" value={preview.values_changed} />
            <Stat label="Kept (typed by hand)" value={preview.values_kept} />
            <Stat label="Not in the unit list" value={preview.units_unknown} />
          </dl>

          {preview.changes.length > 0 ? (
            <div className="max-h-96 overflow-auto rounded border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit</TableHead>
                    <TableHead>Field</TableHead>
                    <TableHead>Now</TableHead>
                    <TableHead>From the file</TableHead>
                  </TableRow>
                </TableHeader>
                <SortBody>
                  {preview.changes.map((c) => (
                    <TableRow key={`${c.unit}-${c.field}`}>
                      <TableCell className="font-medium">{c.unit}</TableCell>
                      <TableCell>{label(c.field)}</TableCell>
                      <TableCell>{show(c.field, c.old)}</TableCell>
                      <TableCell>
                        {show(c.field, c.new)}
                        {c.kept ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            not applied: typed by hand
                          </span>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </SortBody>
              </Table>
            </div>
          ) : null}
          {preview.values_changed + preview.values_kept > preview.changes.length ? (
            <p className="text-xs text-muted-foreground">
              The first {preview.changes.length} of{" "}
              {(preview.values_changed + preview.values_kept).toLocaleString("en-GB")} differences
              are shown.
            </p>
          ) : null}
          {preview.added.length > 0 ? (
            <UnitList title="New units" units={preview.added} total={preview.units_added} />
          ) : null}
          {preview.unknown.length > 0 ? (
            <UnitList
              title={`In this file but not in the unit list (not added${
                parsed.source === "readiness" ? "; usually unsold units" : ""
              })`}
              units={preview.unknown}
              total={preview.units_unknown}
            />
          ) : null}

          <p className="text-xs text-muted-foreground">
            Blank cells keep what the unit list has. Each unit&apos;s status is worked out again
            after applying (CR status, else PM status, else Handover if contracted).
          </p>
          <div className="flex gap-2">
            <Button onClick={apply} disabled={isPending || !!nothing}>
              {nothing ? "Nothing to change" : isPending ? "Applying…" : "Apply to the unit list"}
            </Button>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => {
                reset();
                setFileName("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted/50 p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value.toLocaleString("en-GB")}</dd>
    </div>
  );
}

function UnitList({ title, units, total }: { title: string; units: string[]; total: number }) {
  return (
    <div className="text-sm">
      <p className="font-medium">
        {title}: {total.toLocaleString("en-GB")}
      </p>
      <p className="text-muted-foreground">
        {units.join(", ")}
        {total > units.length ? ", …" : ""}
      </p>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  applyContractorProgress,
  previewContractorProgress,
  progressTemplateRows,
} from "../actions";
import {
  TEMPLATE_COLUMNS,
  readDate,
  readPercent,
  tidyName,
  type ProgressPreview,
  type ProgressRow,
} from "../schema";

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

/**
 * The monthly round trip: download the template (one row per open agreement),
 * fill "Invoiced % to date" from the contractors' invoices, upload, check the
 * preview, apply.
 */
export function ProgressUpload() {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "template" | "reading">("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ProgressRow[] | null>(null);
  const [preview, setPreview] = useState<ProgressPreview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function downloadTemplate() {
    setBusy("template");
    try {
      const result = await progressTemplateRows();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const XLSX = await import("xlsx");
      const body = result.data.map((r) => [
        r.agreement_id,
        r.contractor ?? "",
        r.site_engineer ?? "",
        r.unit_code ?? "",
        r.case_ref ?? "",
        r.scope ?? "",
        r.agreement_ref ?? "",
        Math.round(Number(r.value_egp ?? 0) * 100) / 100,
        Math.round(Number(r.progress ?? 0) * 1000) / 10,
        null,
        r.invoice_no ?? "",
        r.invoice_date ?? "",
      ]);
      const ws = XLSX.utils.aoa_to_sheet([[...TEMPLATE_COLUMNS], ...body]);
      ws["!cols"] = [
        { wch: 38 },
        { wch: 32 },
        { wch: 18 },
        { wch: 14 },
        { wch: 11 },
        { wch: 22 },
        { wch: 10 },
        { wch: 16 },
        { wch: 14 },
        { wch: 16 },
        { wch: 12 },
        { wch: 12 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Progress");
      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Contractor progress ${today}.xlsx`);
    } finally {
      setBusy("");
    }
  }

  async function read(file: File) {
    setRows(null);
    setPreview(null);
    setProblem(null);
    setFileName(file.name);
    setBusy("reading");
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { dense: true });
      const sheet = wb.Sheets[wb.SheetNames[0]!]!;
      const all = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        defval: null,
      });
      // the same cells as Excel shows them, to tell "60%" (a fraction underneath) from 60
      const shown = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: null,
      });
      const hi = all.findIndex((r) => String(r[0] ?? "").startsWith("Agreement ID"));
      if (hi < 0) throw new Error("This is not the progress template: no “Agreement ID” column.");
      const head = all[hi]!.map((c) => String(c ?? "").trim());
      const at = (name: string) => head.indexOf(name);
      const c = {
        id: 0,
        engineer: at("Site engineer"),
        invoiced: at("Invoiced % to date"),
        no: at("Invoice no."),
        date: at("Invoice date"),
      };
      if (c.invoiced < 0) throw new Error("The “Invoiced % to date” column is missing.");
      const out: ProgressRow[] = [];
      for (let i = hi + 1; i < all.length; i++) {
        const r = all[i]!;
        const id = String(r[c.id] ?? "").trim();
        if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
        const poc = readPercent(r[c.invoiced], String(shown[i]?.[c.invoiced] ?? "").includes("%"));
        if (poc !== null && (poc < 0 || poc > 1)) {
          throw new Error(`An invoiced figure is out of range (${String(r[c.invoiced])}).`);
        }
        out.push({
          agreement_id: id,
          poc,
          invoice_no: c.no >= 0 ? String(r[c.no] ?? "").trim() || null : null,
          invoice_date: c.date >= 0 ? readDate(r[c.date]) : null,
          site_engineer: c.engineer >= 0 ? tidyName(r[c.engineer]) : null,
        });
      }
      if (out.length === 0) throw new Error("No agreements found in the file.");
      const checked = await previewContractorProgress({ fileName: file.name, rows: out });
      if (!checked.ok) throw new Error(checked.error);
      setRows(out);
      setPreview(checked.data);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "The file could not be read as Excel.");
    } finally {
      setBusy("");
    }
  }

  function apply() {
    if (!rows) return;
    startTransition(async () => {
      const result = await applyContractorProgress({ fileName, rows });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `Progress recorded on ${result.data.progress_changed} agreements; ${result.data.engineers_changed} site engineers changed.`,
      );
      setRows(null);
      setPreview(null);
      setFileName("");
      router.refresh();
    });
  }

  const nothing = preview && preview.progress_changed === 0 && preview.engineers_changed === 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Button variant="outline" onClick={downloadTemplate} disabled={busy !== ""}>
          {busy === "template" ? "Preparing…" : "Download progress template"}
        </Button>
        <div className="flex flex-col gap-1">
          <Label htmlFor="progress-file" className="text-xs">
            Upload the filled template
          </Label>
          <Input
            id="progress-file"
            type="file"
            accept=".xlsx,.xls"
            className="max-w-xs"
            disabled={busy !== "" || isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        Fill <strong>Invoiced % to date</strong> from each contractor&apos;s latest invoice (leave a
        row blank to keep it as it is). You can correct the site engineer in the same file.
      </p>
      {busy === "reading" ? <p className="text-sm">Reading {fileName}…</p> : null}
      {problem ? <p className="text-destructive text-sm">{problem}</p> : null}
      {preview ? (
        <div className="space-y-3 rounded-lg border p-4 text-sm">
          <p className="font-medium">{fileName}</p>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Agreements in file" value={preview.rows} />
            <Stat label="Progress changed" value={preview.progress_changed} />
            <Stat label="Site engineers changed" value={preview.engineers_changed} />
            <Stat label="Not found" value={preview.unknown} />
          </dl>
          {preview.lower.length > 0 ? (
            <div>
              <p className="font-medium text-amber-700 dark:text-amber-400">
                Lower than recorded before ({preview.lower.length}) — check these:
              </p>
              <p className="text-muted-foreground">
                {preview.lower
                  .slice(0, 30)
                  .map(
                    (l) => `${l.unit ?? ""} agreement ${l.ref}: ${pct(l.before)} → ${pct(l.after)}`,
                  )
                  .join("; ")}
              </p>
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={apply} disabled={isPending || !!nothing}>
              {nothing ? "Nothing to change" : isPending ? "Applying…" : "Apply"}
            </Button>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setRows(null);
                setPreview(null);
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
    <div className="bg-muted/50 rounded-md p-2">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value.toLocaleString("en-GB")}</dd>
    </div>
  );
}

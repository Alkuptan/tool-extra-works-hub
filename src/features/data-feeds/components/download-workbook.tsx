"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WORKBOOK_TABLES, buildWorkbook } from "../workbook";

/**
 * Every feed table, as of now, in one Excel workbook — the same file as the
 * daily script. Read with the admin's own sign-in; finance figures included.
 */
export function DownloadWorkbook() {
  const [step, setStep] = useState<string | null>(null);

  async function download() {
    try {
      const tables: { sheet: string; csv: string }[] = [];
      for (const [path, sheet] of WORKBOOK_TABLES) {
        setStep(`Reading ${sheet}…`);
        const res = await fetch(`/api/workbook/${path}.csv`, { cache: "no-store" });
        if (!res.ok) throw new Error(`${sheet}: ${await res.text()}`);
        tables.push({ sheet, csv: await res.text() });
      }
      setStep("Building the workbook…");
      const XLSX = await import("xlsx");
      const now = new Date();
      const stamp = now.toLocaleString("en-GB", { timeZone: "Africa/Cairo" });
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(now);
      XLSX.writeFile(buildWorkbook(XLSX, tables, stamp), `Extra Works Hub data ${day}.xlsx`);
      toast.success("Workbook downloaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The workbook could not be made.");
    } finally {
      setStep(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={download} disabled={step !== null}>
        {step ?? "Download workbook now"}
      </Button>
      <span className="text-muted-foreground text-xs">
        Every table as of this moment, a sheet each, finance figures included. Takes a few seconds.
      </span>
    </div>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { noteFullCopy } from "../actions";
import { FULL_COPY_EVERY_DAYS, fullCopyAgeText } from "../full-copy";
import { FULL_COPY_TABLES, WORKBOOK_TABLES, buildWorkbook } from "../workbook";

/**
 * Every feed table, as of now, in one Excel workbook — the same file as the
 * daily script. Read with the admin's own sign-in; finance figures included.
 */
export function DownloadWorkbook({
  lastCopy,
}: {
  /** The last full copy noted: its day and time as text, who, how old, whether one is due. */
  lastCopy: { when: string; by: string | null; days: number; due: boolean } | null;
}) {
  const [step, setStep] = useState<string | null>(null);

  async function download(full: boolean) {
    try {
      const tables: { sheet: string; csv: string }[] = [];
      for (const [path, sheet] of full
        ? [...WORKBOOK_TABLES, ...FULL_COPY_TABLES]
        : WORKBOOK_TABLES) {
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
      XLSX.writeFile(
        buildWorkbook(XLSX, tables, stamp),
        `Extra Works Hub ${full ? "full copy" : "data"} ${day}.xlsx`,
      );
      // the day of a full copy is noted, so the tool can say when the next is due
      const noted = full ? await noteFullCopy().catch(() => null) : null;
      if (full && !noted?.ok) {
        toast.warning("Full copy downloaded, but its date could not be noted. Keep the file.");
      } else {
        toast.success(
          full ? "Full copy downloaded. Keep it somewhere safe." : "Workbook downloaded.",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The workbook could not be made.");
    } finally {
      setStep(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => download(false)} disabled={step !== null}>
          {step ?? "Download workbook now"}
        </Button>
        <span className="text-muted-foreground text-xs">
          Every table as of this moment, a sheet each, finance figures included. Takes a few
          seconds.
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => download(true)} disabled={step !== null}>
          {step ?? "Download a full copy"}
        </Button>
        <span className="text-muted-foreground text-xs">
          The same, plus the history: every progress entry, assignment, change made by hand, hold,
          request, update, agreement, client and team, and the contractor invoices saved for each
          month. The tool has no automatic backup, so download this regularly and keep it in a safe
          folder.
        </span>
      </div>
      <p
        data-full-copy
        className={
          !lastCopy || lastCopy.due
            ? "text-sm font-medium text-amber-700 dark:text-amber-400"
            : "text-muted-foreground text-sm"
        }
      >
        {lastCopy
          ? `Last full copy: ${lastCopy.when} (${fullCopyAgeText(lastCopy.days)})${
              lastCopy.by ? `, by ${lastCopy.by}` : ""
            }.${lastCopy.due ? " A new one is due." : ""}`
          : "No full copy has been downloaded yet."}{" "}
        {!lastCopy || lastCopy.due
          ? `Download one every ${FULL_COPY_EVERY_DAYS} days and keep it in the safe shared folder.`
          : null}
      </p>
    </div>
  );
}

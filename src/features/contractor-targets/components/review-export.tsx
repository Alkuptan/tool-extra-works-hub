"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { contractorReviewRows } from "../actions";
import { REVIEW_PROGRESS_COLUMN, REVIEW_WIDTHS, reviewGrid } from "../review-sheet";

/**
 * Downloads the sheet for reviewing the contractors' invoices: a line per
 * contractor agreement (quotation, contractor, serial, GS / OD) with the
 * progress the PM has recorded now, After and Before Delivery together. The
 * workbook is built here, in the browser.
 */
export function ReviewExport() {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const result = await contractorReviewRows();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.length === 0) {
        toast.error("There is no contractor agreement to list.");
        return;
      }
      const grid = reviewGrid(result.data);
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet(grid);
      for (let r = 1; r < grid.length; r++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c: REVIEW_PROGRESS_COLUMN })];
        if (cell) cell.z = "0.00%";
      }
      sheet["!cols"] = REVIEW_WIDTHS.map((wch) => ({ wch }));
      sheet["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: grid.length - 1, c: grid[0].length - 1 },
        }),
      };
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Agreements");
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
      XLSX.writeFile(book, `Contractor review ${day}.xlsx`);
      toast.success(`Downloaded ${result.data.length.toLocaleString("en-GB")} agreements.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The sheet could not be made.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={download} disabled={busy}>
      <Download aria-hidden className="size-4" />
      {busy ? "Preparing…" : "Contractor review sheet"}
    </Button>
  );
}

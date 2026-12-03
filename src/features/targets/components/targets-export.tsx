"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { targetSheets, type TargetExportRow } from "../export";

/**
 * The targets on the screen as an Excel workbook, to work the figures in.
 * A PM gets their own list; an admin or viewer gets a summary by PM, every
 * case on one sheet, and a sheet per PM. It follows the filters in use.
 */
export function TargetsExport({
  rows,
  monthLabel,
  perPm,
}: {
  rows: TargetExportRow[];
  monthLabel: string;
  /** Everyone's targets (admin, viewer) rather than one PM's own. */
  perPm: boolean;
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      // the spreadsheet library is loaded only when asked for
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      for (const sheet of targetSheets(rows, monthLabel, perPm)) {
        const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
        for (let r = sheet.headerRows; r < sheet.rows.length; r++) {
          for (const c of sheet.percentColumns) {
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            if (cell && typeof cell.v === "number") cell.z = "0.0%";
          }
          for (const c of sheet.moneyColumns) {
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            if (cell && typeof cell.v === "number") cell.z = "#,##0";
          }
        }
        ws["!cols"] = sheet.widths.map((wch) => ({ wch }));
        XLSX.utils.book_append_sheet(wb, ws, sheet.name);
      }
      XLSX.writeFile(wb, `${perPm ? "Targets" : "My targets"} ${monthLabel}.xlsx`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={download}
      disabled={busy || rows.length === 0}
    >
      <Download className="h-3.5 w-3.5" />
      {busy ? "Preparing…" : "Download Excel"}
    </Button>
  );
}

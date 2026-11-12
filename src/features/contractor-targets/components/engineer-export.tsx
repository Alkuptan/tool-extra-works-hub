"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export type EngineerExportRow = {
  unit: string;
  caseRef: string;
  scope: string;
  agreement: string;
  value: number;
  current: number;
  target: number;
  targetEgp: number;
};

/** One site engineer's targets as an Excel file to send, like the old per-engineer tabs. */
export function EngineerExport({
  contractor,
  engineer,
  monthLabel,
  rows,
}: {
  contractor: string;
  engineer: string;
  monthLabel: string;
  rows: EngineerExportRow[];
}) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const head = [
        "Unit",
        "Case",
        "Scope",
        "Agreement",
        "Agreement value (EGP)",
        "Progress now",
        "Target progress",
        "Target (EGP)",
      ];
      const body = rows.map((r) => [
        r.unit,
        r.caseRef,
        r.scope,
        r.agreement,
        Math.round(r.value * 100) / 100,
        r.current,
        r.target,
        Math.round(r.targetEgp),
      ]);
      const total = rows.reduce((s, r) => s + r.targetEgp, 0);
      const ws = XLSX.utils.aoa_to_sheet([
        [`${contractor} — ${engineer} — ${monthLabel} targets`],
        head,
        ...body,
        ["Total", "", "", "", "", "", "", Math.round(total)],
      ]);
      // progress columns as percentages
      for (let i = 0; i < body.length; i++) {
        for (const col of ["F", "G"]) {
          const cell = ws[`${col}${i + 3}`];
          if (cell) cell.z = "0%";
        }
      }
      ws["!cols"] = [
        { wch: 14 },
        { wch: 11 },
        { wch: 22 },
        { wch: 10 },
        { wch: 18 },
        { wch: 13 },
        { wch: 14 },
        { wch: 14 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, engineer.slice(0, 31) || "Targets");
      XLSX.writeFile(wb, `${engineer} ${monthLabel} targets.xlsx`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={download} disabled={busy}>
      {busy ? "Preparing…" : "Excel"}
    </Button>
  );
}

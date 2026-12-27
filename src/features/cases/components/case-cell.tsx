import { formatDate, formatEgp, formatPercent } from "@/lib/format";
import type { CaseColumnKey } from "../columns";
import { STREAM_LABELS, latestNote } from "../labels";
import type { CaseListRow } from "../queries";
import { ScheduleBadge, StatusBadge } from "./status-badge";

/** What one column shows for one case. Text that may be long is cut and shown whole on hover. */
export function caseCell(
  key: CaseColumnKey,
  c: CaseListRow,
): { text: React.ReactNode; title?: string } {
  switch (key) {
    case "unit":
      return { text: c.unit_code ?? "—", title: c.unit_code ?? "" };
    case "stream":
      return { text: c.stream ? STREAM_LABELS[c.stream] : "—" };
    case "quotation":
      return { text: c.quotation_id ?? "—" };
    case "paid_on":
      return { text: formatDate(c.invoice_paid_on) };
    case "amount":
      return { text: formatEgp(c.amount_before_vat_egp) };
    case "scope":
      return {
        text: c.scope_of_work ?? c.service ?? "—",
        title: c.scope_of_work ?? c.service ?? "",
      };
    case "status":
      return {
        text: (
          <>
            <StatusBadge status={c.status} schedule={c.schedule_status} />
            {c.value_changed_flag ? (
              <div className="truncate text-xs text-destructive" title="value changed in import">
                value changed in import
              </div>
            ) : null}
          </>
        ),
      };
    case "pm":
      return { text: c.pm_names ?? "—", title: c.pm_names ?? "" };
    case "contractor":
      return { text: c.contractor ?? "—", title: c.contractor ?? "" };
    case "progress":
      return { text: formatPercent(c.poc_current) };
    case "note": {
      const latest = latestNote(c.notes);
      return { text: latest ?? "—", title: c.notes ?? "" };
    }
    case "max_contractual":
      return { text: formatDate(c.max_contractual) };
    case "actual_finish":
      return { text: formatDate(c.actual_finish) };
    case "case_ref":
      return { text: c.case_ref ?? "—" };
    case "client":
      return { text: c.client_name ?? "—", title: c.client_name ?? "" };
    case "zone":
      return { text: c.zone ?? c.sector ?? "—", title: c.zone ?? c.sector ?? "" };
    case "schedule":
      return { text: <ScheduleBadge schedule={c.schedule_status} /> };
    case "delayed_days":
      return { text: c.delayed_days === null ? "—" : Math.round(c.delayed_days) };
    case "max_planned":
      return { text: formatDate(c.max_planned) };
    case "contractual_days":
      return {
        text: c.contractual_duration_days === null ? "—" : c.contractual_duration_days,
      };
    case "backlog":
      return { text: formatEgp(c.backlog_egp) };
    case "invoice_date":
      return { text: formatDate(c.invoice_date) };
    case "entry":
      // the row draws the box itself
      return { text: null };
  }
}

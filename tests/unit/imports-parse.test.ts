import { describe, expect, it } from "vitest";
import {
  ReportError,
  cleanDate,
  lastTableRows,
  parseReport,
  previewKeys,
} from "@/features/imports/parse";

// Shaped like the real iGouna downloads: a company block in its own table,
// then the data table last. The Invoice Detail report has no company block.
const company = (name: string) =>
  `<html><body><table><tr><td><table><tr><td>${name}</td></tr><tr><td>El Gouna - Red Sea</td></tr></table></td></tr></table>`;

const detail = `<html><body><table><thead><tr class="t2">
<td>#</td><td>Invoice ID</td><td>Qt.ID</td><td>Date</td><td>Client ID</td><td>Client</td><td>Unit ID</td><td>Unit</td>
<td>Sector</td><td>Unit Type</td><td>Service</td><td>SubTotal</td><td>Base SubTotal</td><td>Discount</td><td>Tax</td>
<td>Total</td><td>Sub Amount</td><td>Rate</td><td>Agr.ID</td><td>Agr SubTotal</td><td>Agr Total</td><td>Cost</td>
<td>Base Cost</td><td>Cost before Tax</td><td>Base Cost before Tax</td><td>Ledger Cost</td><td>Qt Rate</td>
<td>Margin</td><td>Completion Ratio</td><td>Completion Date</td></tr></thead><tbody>
<tr><td>1</td><td>10950</td><td>19757</td><td>2026-05-03</td><td>42</td><td>Sample &amp; Co</td><td>107</td><td>Ph2-Villa-4</td>
<td>Phase 2</td><td>Villa</td><td>Walkways &amp; Deck</td><td>10408.64</td><td>540869.36</td><td></td><td>1457.21</td>
<td>11865.85</td><td>616591.10</td><td>51.96</td><td>13989</td><td>452595.24</td><td>475225.00</td><td>10085.66</td>
<td>524086.18</td><td>8847.07</td><td>459724.72</td><td></td><td>51.96</td><td>16.32%</td><td>100.00</td><td>2026-06-23</td></tr>
<tr><td>2</td><td>10951</td><td>19758</td><td>2026-05-04</td><td>43</td><td>Second  Client</td><td>108</td><td>W-26</td>
<td>Nubia</td><td></td><td>Administrative fees</td><td>500.00</td><td>500.00</td><td></td><td>70.00</td>
<td>570.00</td><td>570.00</td><td>1.00</td><td></td><td></td><td></td><td></td>
<td></td><td></td><td></td><td></td><td>1.00</td><td>100.00%</td><td></td><td></td></tr>
</tbody></table></body></html>`;

const agreement =
  company("El Gouna Services") +
  `<table><tr><td>2</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td>980000.00</td><td></td><td></td></tr>
<tr><td>Serial</td><td>Agr.ID</td><td>Inv.ID</td><td>Qt.ID</td><td>Subcontract Serial</td><td>Job Number</td><td>SubContractor</td>
<td>Engineer</td><td>Unit</td><td>Client</td><td>Period</td><td>Date</td><td>Currency</td><td>Rate</td><td>Total</td></tr>
<tr><td>1</td><td>13628</td><td>10668</td><td>19421</td><td>3143</td><td></td><td>Red Sea Company- El Golf Project</td>
<td>Sample Engineer</td><td>Ph1-Villa-15</td><td>A Client</td><td>75</td><td>2026-01-28</td><td>LE</td><td>1.0000</td><td>203775.00</td></tr>
<tr><td>2</td><td>13629</td><td>10669</td><td>19422</td><td>3144</td><td>5016</td><td>Elec Soft Maintenance</td>
<td>Sample Engineer</td><td>Ph1-Villa-15</td><td>A Client</td><td></td><td>2026-02-09</td><td>LE</td><td>1.0000</td><td>-1,500.50</td></tr>
</table></body></html>`;

const summary =
  company("Orascom Development Egypt") +
  `<table><tr><td></td><td></td><td></td></tr>
<tr><td>Sr</td><td>ClientID</td><td>Client</td><td>ContractID</td><td>Invoice ID</td><td>Quotation ID</td><td>Date</td>
<td>Currency</td><td>Invoice Cap</td><td>Service</td><td>Rate</td><td>Subtotal</td><td>Tax</td><td>Total</td>
<td>Subtotal (EGP)</td><td>Tax (EGP)</td><td>Total (EGP)</td><td>UnitID</td><td>Unit</td></tr>
<tr><td>1</td><td>17281</td><td>A Client</td><td>31399</td><td>1684</td><td>4000</td><td>05/01/2026</td>
<td>USD</td><td>60.0000</td><td>-</td><td>47.6464</td><td>8234.74</td><td>1152.86</td><td>9387.60</td>
<td>392355.72</td><td>54929.63</td><td>447285.34</td><td>14365</td><td>GV-84</td></tr></table></body></html>`;

describe("lastTableRows", () => {
  it("reads only the last table and decodes entities", () => {
    const rows = lastTableRows(detail);
    expect(rows).toHaveLength(3);
    expect(rows[1]![5]).toBe("Sample & Co");
  });
  it("returns nothing for a file with no table", () => {
    expect(lastTableRows("not a report")).toEqual([]);
  });
});

describe("cleanDate", () => {
  it("accepts both shapes iGouna uses", () => {
    expect(cleanDate("2026-05-03")).toBe("2026-05-03");
    expect(cleanDate("05/01/2026")).toBe("2026-01-05"); // day first
    expect(cleanDate("10/11/2026 14:07")).toBe("2026-11-10");
    expect(cleanDate("soon")).toBe("");
  });
});

describe("parseReport — Invoice Detail", () => {
  const report = parseReport(detail);
  it("recognises the report and that it names no finance system", () => {
    expect(report.reportType).toBe("invoice_detail");
    expect(report.financeSystem).toBeNull();
    expect(report.rows).toHaveLength(2);
    expect(report.dateFrom).toBe("2026-05-03");
    expect(report.dateTo).toBe("2026-05-04");
  });
  it("maps the money columns: before VAT, including VAT, agreement, dry cost", () => {
    const row = report.rows[0]!;
    expect(row.invoice_id).toBe("10950");
    expect(row.quotation_id).toBe("19757");
    expect(row.amount_before_vat_egp).toBe("540869.36");
    expect(row.total_incl_vat_egp).toBe("616591.10");
    expect(row.agreement_subtotal_egp).toBe("452595.24");
    expect(row.dry_cost_egp).toBe("524086.18");
    expect(row.client_name).toBe("Sample & Co");
  });
  it("turns the completion percent into a fraction and leaves blanks blank", () => {
    expect(report.rows[0]!.igouna_completion_ratio).toBe("1");
    expect(report.rows[1]!.igouna_completion_ratio).toBe("");
    expect(report.rows[1]!.dry_cost_egp).toBe("");
    expect(report.rows[1]!.unit_type).toBe("");
  });
  it("collapses stray whitespace in text", () => {
    expect(report.rows[1]!.client_name).toBe("Second Client");
  });
  it("builds invoice + quotation pairs for the finance-system check", () => {
    expect(previewKeys(report)).toEqual([
      { id: "10950", ref: "19757" },
      { id: "10951", ref: "19758" },
    ]);
  });
});

describe("parseReport — Agreement Report", () => {
  const report = parseReport(agreement);
  it("reads the finance system from the header and skips the totals row", () => {
    expect(report.reportType).toBe("agreement");
    expect(report.financeSystem).toBe("GS");
    expect(report.rows).toHaveLength(2);
  });
  it("keeps credit notes and strips thousands separators", () => {
    expect(report.rows[1]!.total).toBe("-1500.50");
    expect(report.rows[1]!.period_days).toBe("");
    expect(report.rows[1]!.job_number).toBe("5016");
  });
  it("pairs agreement id with invoice id", () => {
    expect(previewKeys(report)[0]).toEqual({ id: "13628", ref: "10668" });
  });
});

describe("parseReport — Invoice Summary", () => {
  const report = parseReport(summary);
  it("recognises OD Real Estate and the day-first date", () => {
    expect(report.reportType).toBe("invoice_summary");
    expect(report.financeSystem).toBe("RE");
    expect(report.rows[0]!.invoice_date).toBe("2026-01-05");
    expect(report.rows[0]!.amount_before_vat_egp).toBe("392355.72");
    expect(report.rows[0]!.total_incl_vat_egp).toBe("447285.34");
    expect(report.rows[0]!.unit_code).toBe("GV-84");
  });
});

describe("parseReport — refusals", () => {
  it("refuses a table that is not an iGouna report", () => {
    expect(() => parseReport("<table><tr><td>Name</td><td>Age</td></tr></table>")).toThrow(
      ReportError,
    );
  });
  it("refuses a report with a header and no rows", () => {
    const empty = detail.replace(/<tbody>[\s\S]*<\/tbody>/, "<tbody></tbody>");
    expect(() => parseReport(empty)).toThrow(ReportError);
  });
});

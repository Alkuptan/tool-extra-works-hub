/**
 * Sets the lines of the contractors' invoices against what the tool holds
 * (plan 075, DECISIONS 0084). Pure: the screen, the workbook and the unit
 * test read the same rows.
 *
 * The revenue rule (owner, 2026-12-21): an agreement earns the case's invoice
 * in the proportion of the agreement to the case's dry cost, as the work
 * progresses. Invoice 200, dry cost 100, agreement 50: 25% done is
 * 200 × 50 / 100 × 25% = 25. The progress used is the PM's; the contractor's
 * own figure is shown beside it to compare.
 */
import type { Contractor, FileLine, System } from "./parse";

/** An agreement as the database hands it over (0080 contractor_invoice_lines), in this order. */
export type ToolLine = [
  system: System,
  serial: string,
  contractor: string | null,
  agreementId: number,
  quotation: number | null,
  caseRef: string | null,
  caseId: string | null,
  unit: string | null,
  stream: string | null,
  status: string | null,
  kind: "works" | "historic" | "not_works" | "no_case",
  agreementEgp: number,
  invoiceEgp: number | null,
  dryEgp: number | null,
  dryFrom: "record" | "agreements" | null,
  pocStart: number | null,
  pocEnd: number | null,
  pocNow: number | null,
  pm: string | null,
];

export type InvoiceFile = {
  name: string;
  contractor: Contractor;
  system: System;
  lines: FileLine[];
  /** Every line the file held, when only the ones worth listing are at hand (a saved month). */
  linesRead?: number;
};

export type Check = "same" | "contractor_ahead" | "pm_ahead" | "";

export const CHECK_LABELS: Record<Check, string> = {
  same: "Same",
  contractor_ahead: "Contractor ahead of PM",
  pm_ahead: "PM ahead of contractor",
  "": "",
};

/** One line of an invoice with its agreement in the tool. */
export type ReviewRow = {
  id: string;
  /** The line of the file: shared by the rows of a serial held by two agreements. */
  line: string;
  file: string;
  tab: string;
  system: System;
  serial: string;
  unitFile: string;
  works: string;
  moved: boolean;
  before: number;
  month: number;
  total: number;
  claim: number | null;
  valueFile: number | null;
  /** The month's invoice worked out: the value in the file × (total − before). */
  invoiceValue: number | null;
  /** What the file claims ÷ the value worked out (1.14 = with 14% tax). */
  claimRatio: number | null;
  found: boolean;
  /** A second or later agreement of the same serial: the file's own figures are on the first. */
  extra: boolean;
  agreementId: number | null;
  quotation: number | null;
  caseRef: string | null;
  caseId: string | null;
  unit: string | null;
  stream: string | null;
  status: string | null;
  pm: string | null;
  agreementEgp: number | null;
  invoiceEgp: number | null;
  dryEgp: number | null;
  /** Agreement ÷ dry cost of the case. */
  share: number | null;
  pmStart: number | null;
  pmEnd: number | null;
  pmNow: number | null;
  pmMonth: number | null;
  /** Contractor's total minus the PM's figure at the end of the month. */
  difference: number | null;
  /** The same against the PM's figure now. */
  differenceNow: number | null;
  /** The difference at the month's end in money: the agreement × the difference. */
  differenceEgp: number | null;
  check: Check;
  /** Revenue on the PM's progress: of the month, and to the month's end. */
  revenueMonth: number | null;
  revenueToDate: number | null;
  /** The same on the contractor's own figures, to compare. */
  claimedMonth: number | null;
  claimedToDate: number | null;
  /** The case invoice × the share: what 100% of the agreement earns. */
  base: number | null;
  note: string;
};

/** The contractor a file is from, as the tool names its subcontractors. */
export const CONTRACTOR_WORDS: Record<Contractor, string[]> = {
  golf: ["red sea", "golf"],
  marina: ["red sea", "marina"],
};

export const CONTRACTOR_LABELS: Record<Contractor, string> = {
  golf: "Red Sea, Golf",
  marina: "Red Sea, Marina",
};

const isFrom = (name: string | null, contractor: Contractor) => {
  const lower = (name ?? "").toLowerCase();
  return CONTRACTOR_WORDS[contractor].every((word) => lower.includes(word));
};

/** A line that is finished and did not move tells nothing: it is not asked for or listed. */
export const worthListing = (line: FileLine) => line.month !== 0 || line.total < 0.9999;

/** The serials to ask the database for: [system, serial], each once. */
export function keysToAsk(files: InvoiceFile[]): [System, string][] {
  const seen = new Map<string, [System, string]>();
  for (const file of files) {
    for (const line of file.lines) {
      if (worthListing(line)) seen.set(`${file.system}|${line.serial}`, [file.system, line.serial]);
    }
  }
  return [...seen.values()];
}

const OPEN = new Set(["not_started", "in_progress", "hold"]);
const TOLERANCE = 0.005;
const cents = (value: number) => Math.round(value * 100) / 100;

/** Agreements with the serial, the one whose value is nearest the file's first. */
function nearestFirst(hits: ToolLine[], value: number | null): ToolLine[] {
  if (hits.length === 1 || !value) return hits;
  const distance = (hit: ToolLine) =>
    Math.min(Math.abs(hit[11] - value), Math.abs(hit[11] - value * 1.14)) / value;
  return [...hits].sort((a, b) => distance(a) - distance(b));
}

/** The value in the file against the agreement in the tool: the same, or the same with 14% tax. */
const sameValue = (file: number, agreement: number) =>
  [1, 1.14].some((tax) => Math.abs(agreement - file * tax) <= Math.max(1, file * tax * 0.01));

/**
 * A row per agreement: a line of an invoice whose serial is held by two
 * agreements of the contractor gives two rows, each with its own money.
 */
export function reviewRows(files: InvoiceFile[], tool: ToolLine[]): ReviewRow[] {
  const bySerial = new Map<string, ToolLine[]>();
  for (const line of tool) {
    const key = `${line[0]}|${line[1]}`;
    bySerial.set(key, [...(bySerial.get(key) ?? []), line]);
  }

  const rows: ReviewRow[] = [];
  files.forEach((file, fileIndex) => {
    file.lines.forEach((line, lineIndex) => {
      if (!worthListing(line)) return;
      const all = bySerial.get(`${file.system}|${line.serial}`) ?? [];
      const hits = nearestFirst(
        all.filter((hit) => isFrom(hit[2], file.contractor)),
        line.value,
      );
      const moved = line.month !== 0;
      // the contractor's own arithmetic: the month's invoice from before and total
      const gained = line.total - line.before;
      const invoiceValue = line.value === null ? null : cents(line.value * gained);
      const fileNotes: string[] = [];
      if (Math.abs(gained - line.month) > 0.0005) {
        fileNotes.push("this month is not the total minus before in the file");
      }
      const blank = (): ReviewRow => ({
        id: `${fileIndex}-${lineIndex}`,
        line: `${fileIndex}-${lineIndex}`,
        file: file.name,
        tab: line.tab,
        system: file.system,
        serial: line.serial,
        unitFile: line.unit,
        works: line.works,
        moved,
        before: line.before,
        month: line.month,
        total: line.total,
        claim: line.claim,
        valueFile: line.value,
        invoiceValue,
        claimRatio:
          line.claim !== null && invoiceValue
            ? Math.round((line.claim / invoiceValue) * 1000) / 1000
            : null,
        found: false,
        extra: false,
        agreementId: null,
        quotation: null,
        caseRef: null,
        caseId: null,
        unit: null,
        stream: null,
        status: null,
        pm: null,
        agreementEgp: null,
        invoiceEgp: null,
        dryEgp: null,
        share: null,
        pmStart: null,
        pmEnd: null,
        pmNow: null,
        pmMonth: null,
        difference: null,
        differenceNow: null,
        differenceEgp: null,
        check: "",
        revenueMonth: null,
        revenueToDate: null,
        claimedMonth: null,
        claimedToDate: null,
        base: null,
        note: "",
      });
      if (hits.length === 0) {
        rows.push({
          ...blank(),
          note: [
            all.length > 0
              ? "the tool holds this serial for another contractor only"
              : "serial not found in the tool",
            ...fileNotes,
          ].join("; "),
        });
        return;
      }
      // not started in the file and closed in the tool: nothing to review
      if (!moved && line.total === 0 && !hits.some((hit) => hit[9] && OPEN.has(hit[9]))) return;

      hits.forEach((hit, hitIndex) => {
        const row = blank();
        row.found = true;
        const notes = hitIndex === 0 ? [...fileNotes] : [];
        const [, , , agreementId, quotation, caseRef, caseId, unit, stream, status, kind] = hit;
        const [agreementEgp, invoiceEgp, dryEgp, dryFrom, pocStart, pocEnd, pocNow, pm] = hit.slice(
          11,
        ) as [
          number,
          number | null,
          number | null,
          string | null,
          number | null,
          number | null,
          number | null,
          string | null,
        ];
        Object.assign(row, { agreementId, quotation, caseRef, caseId, unit, stream, status, pm });
        row.agreementEgp = agreementEgp;
        row.invoiceEgp = invoiceEgp;
        row.dryEgp = dryEgp;
        row.pmStart = pocStart;
        row.pmEnd = pocEnd;
        row.pmNow = pocNow;
        if (hits.length > 1) {
          notes.push(`agreement ${hitIndex + 1} of ${hits.length} with this serial in the tool`);
        }
        if (hitIndex > 0) {
          // the file has one line: its value, claim and invoice value stay on the first row
          row.id = `${row.id}-${hitIndex}`;
          row.extra = true;
          row.claim = null;
          row.valueFile = null;
          row.invoiceValue = null;
          row.claimRatio = null;
        } else if (hits.length === 1 && line.value && !sameValue(line.value, agreementEgp)) {
          notes.push("the value in the file is not the agreement in the tool");
        }
        if (kind === "no_case") notes.push("the agreement is not on a case");
        if (kind === "historic") notes.push("historic case");
        if (kind === "not_works") notes.push("not a works case: no PM progress");
        if (dryFrom === "agreements") {
          notes.push("no dry cost on record: the case's agreements added up");
        }

        if (pocStart !== null && pocEnd !== null) {
          row.pmMonth = pocEnd - pocStart;
          row.difference = line.total - pocEnd;
          row.differenceNow = pocNow === null ? null : line.total - pocNow;
          row.differenceEgp = cents(agreementEgp * row.difference);
          row.check =
            row.difference > TOLERANCE
              ? "contractor_ahead"
              : row.difference < -TOLERANCE
                ? "pm_ahead"
                : "same";
        }
        if (dryEgp && dryEgp > 0) {
          row.share = agreementEgp / dryEgp;
          if (row.share > 1.05) notes.push("the agreement is above the dry cost on record");
          if (invoiceEgp !== null) {
            const base = invoiceEgp * row.share;
            row.base = base;
            row.claimedMonth = cents(base * line.month);
            row.claimedToDate = cents(base * line.total);
            if (row.pmMonth !== null && pocEnd !== null) {
              row.revenueMonth = cents(base * row.pmMonth);
              row.revenueToDate = cents(base * pocEnd);
            }
          }
        } else if (kind !== "no_case") {
          notes.push("no dry cost: revenue not worked out");
        }
        row.note = notes.join("; ");
        rows.push(row);
      });
    });
  });
  return rows;
}

export type FileSummary = {
  file: string;
  /** Lines read from the file, the finished ones included. */
  read: number;
  listed: number;
  notFound: number;
  moved: number;
  /** What the contractor claims for the month in the file. */
  claimed: number;
  /** The month's invoice worked out from before and total, on the values in the file. */
  invoiceValue: number;
  /** Where the contractor is ahead of the PM at the month's end, in agreement money. */
  aheadEgp: number;
  revenueMonth: number;
  claimedMonth: number;
  same: number;
  contractorAhead: number;
  pmAhead: number;
};

/** A line per file, the moved lines counted; the last one is the total. */
export function summarize(files: InvoiceFile[], rows: ReviewRow[]): FileSummary[] {
  const out = files.map((file): FileSummary => {
    const mine = rows.filter((row) => row.file === file.name);
    const found = mine.filter((row) => row.found);
    // a line of the file is counted once, whatever number of agreements it has
    const lines = found.filter((row) => !row.extra);
    const moved = lines.filter((row) => row.moved);
    const sum = (list: ReviewRow[], value: (row: ReviewRow) => number | null) =>
      cents(list.reduce((total, row) => total + (value(row) ?? 0), 0));
    return {
      file: file.name,
      read: file.linesRead ?? file.lines.length,
      listed: lines.length,
      notFound: mine.length - found.length,
      moved: moved.length,
      claimed: sum(moved, (row) => row.claim),
      invoiceValue: sum(moved, (row) => row.invoiceValue),
      aheadEgp: sum(
        found.filter((row) => row.check === "contractor_ahead"),
        (row) => row.differenceEgp,
      ),
      revenueMonth: sum(found, (row) => row.revenueMonth),
      claimedMonth: sum(found, (row) => row.claimedMonth),
      same: moved.filter((row) => row.check === "same").length,
      contractorAhead: moved.filter((row) => row.check === "contractor_ahead").length,
      pmAhead: moved.filter((row) => row.check === "pm_ahead").length,
    };
  });
  const add = (key: Exclude<keyof FileSummary, "file">) =>
    cents(out.reduce((total, line) => total + line[key], 0));
  return [
    ...out,
    {
      file: "Total",
      read: add("read"),
      listed: add("listed"),
      notFound: add("notFound"),
      moved: add("moved"),
      claimed: add("claimed"),
      invoiceValue: add("invoiceValue"),
      aheadEgp: add("aheadEgp"),
      revenueMonth: add("revenueMonth"),
      claimedMonth: add("claimedMonth"),
      same: add("same"),
      contractorAhead: add("contractorAhead"),
      pmAhead: add("pmAhead"),
    },
  ];
}

/**
 * What-if (plan 078): the total the admin would approve for a line in place
 * of the contractor's, as fractions keyed by the line. Kept only when the admin saves the month (plan 079).
 */
export type Approved = Record<string, number>;

/** The total approved for a row: the admin's figure, else the contractor's own. */
export const approvedTotal = (row: ReviewRow, approved: Approved) =>
  approved[row.line] ?? row.total;

/** A row on the approved total: what is added this month, its invoice value and its revenue. */
export function approvedFigures(row: ReviewRow, approved: Approved) {
  const month = approvedTotal(row, approved) - row.before;
  return {
    month,
    invoiceValue: row.valueFile === null ? null : cents(row.valueFile * month),
    revenue: row.base === null ? null : cents(row.base * month),
  };
}

/** The invoice and the revenue as claimed and as approved, over the rows given. */
export function whatIfTotals(rows: ReviewRow[], approved: Approved) {
  const found = rows.filter((row) => row.found);
  let invoiceClaimed = 0;
  let invoiceApproved = 0;
  let revenueClaimed = 0;
  let revenueApproved = 0;
  for (const row of found) {
    const now = approvedFigures(row, approved);
    invoiceClaimed += row.invoiceValue ?? 0;
    invoiceApproved += now.invoiceValue ?? 0;
    revenueClaimed += row.claimedMonth ?? 0;
    revenueApproved += now.revenue ?? 0;
  }
  return {
    changed: found.filter(
      (row) => !row.extra && row.line in approved && approved[row.line] !== row.total,
    ).length,
    invoiceClaimed: cents(invoiceClaimed),
    invoiceApproved: cents(invoiceApproved),
    revenueClaimed: cents(revenueClaimed),
    revenueApproved: cents(revenueApproved),
    revenuePm: cents(found.reduce((total, row) => total + (row.revenueMonth ?? 0), 0)),
  };
}

/** Every line where the contractor is ahead brought down to the PM's figure (never under "before"). */
export function approveAtPm(rows: ReviewRow[]): Approved {
  const out: Approved = {};
  for (const row of rows) {
    if (row.found && !row.extra && row.check === "contractor_ahead" && row.pmEnd !== null) {
      out[row.line] = Math.max(row.before, row.pmEnd);
    }
  }
  return out;
}

/** A line as a month keeps it: the file's own figures and the total approved (null: the contractor's own). */
export type KeptLine = FileLine & { approved: number | null };

/** A file as a month keeps it, with the totals of the day it is saved. */
export type KeptFile = {
  name: string;
  system: System;
  contractor: Contractor;
  linesRead: number;
  lines: KeptLine[];
  invoiceClaimed: number;
  invoiceApproved: number;
  revenueApproved: number;
  revenuePm: number;
};

/**
 * What to keep of a review (plan 079): per file, the lines worth listing with
 * the total approved for each, and the totals as they stand now.
 */
export function filesToKeep(
  files: InvoiceFile[],
  rows: ReviewRow[],
  approved: Approved,
): KeptFile[] {
  const each = files.map((file, fileIndex) => {
    const lines: KeptLine[] = [];
    file.lines.forEach((line, lineIndex) => {
      if (!worthListing(line)) return;
      const given = approved[`${fileIndex}-${lineIndex}`];
      lines.push({
        ...line,
        works: line.works.slice(0, 400),
        approved: given === undefined || given === line.total ? null : given,
      });
    });
    const totals = whatIfTotals(
      rows.filter((row) => row.line.startsWith(`${fileIndex}-`)),
      approved,
    );
    return {
      name: file.name,
      system: file.system,
      contractor: file.contractor,
      linesRead: file.linesRead ?? file.lines.length,
      lines,
      invoiceClaimed: totals.invoiceClaimed,
      invoiceApproved: totals.invoiceApproved,
      revenueApproved: totals.revenueApproved,
      revenuePm: totals.revenuePm,
    };
  });
  // Two files of one contractor and system (two invoices sent in a month,
  // with different cases) are kept as one: their lines after each other.
  const kept = new Map<string, KeptFile>();
  for (const file of each) {
    const key = `${file.system}|${file.contractor}`;
    const first = kept.get(key);
    if (!first) {
      kept.set(key, file);
      continue;
    }
    first.name = `${first.name} + ${file.name}`.slice(0, 300);
    first.linesRead += file.linesRead;
    first.lines.push(...file.lines);
    first.invoiceClaimed += file.invoiceClaimed;
    first.invoiceApproved += file.invoiceApproved;
    first.revenueApproved += file.revenueApproved;
    first.revenuePm += file.revenuePm;
  }
  return [...kept.values()];
}

/** The approved totals of files opened from what was kept, keyed as `reviewRows` keys the lines. */
export function approvedOfKept(files: { lines: { approved: number | null }[] }[]): Approved {
  const out: Approved = {};
  files.forEach((file, fileIndex) => {
    file.lines.forEach((line, lineIndex) => {
      if (line.approved !== null) out[`${fileIndex}-${lineIndex}`] = line.approved;
    });
  });
  return out;
}

/**
 * Two files of the same contractor and system are kept together, unless a
 * line worth listing is in both: it would be counted twice. Names the line.
 */
export function sameLineTwice(files: InvoiceFile[]): string | null {
  const seen = new Map<string, string>();
  for (const file of files) {
    const own = new Set<string>();
    for (const line of file.lines) {
      if (!worthListing(line)) continue;
      const key = `${file.system}|${file.contractor}|${line.serial.trim().toLowerCase()}`;
      const first = seen.get(key);
      if (first && first !== file.name && !own.has(key)) {
        return `${line.serial} is in ${first} and in ${file.name}`;
      }
      if (!first) seen.set(key, file.name);
      own.add(key);
    }
  }
  return null;
}

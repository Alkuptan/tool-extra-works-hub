/**
 * The "contractor invoices review" sheet (plan 074): a line per contractor
 * agreement, to look up against the contractors' invoices. Pure: the browser
 * builds the workbook and the unit test reads the same list.
 */

/** A line as the database hands it over (0079 contractor_review_sheet), in this order. */
export type ReviewLine = [
  key: string,
  quotation: number | null,
  contractor: string | null,
  serial: string,
  system: string,
  agreementId: number,
  unit: string | null,
  stream: string | null,
  pm: string | null,
  poc: number,
  status: string | null,
];

type Cell = string | number | null;

const STREAMS: Record<string, string> = {
  after_delivery: "After Delivery",
  before_delivery: "Before Delivery",
};

export const REVIEW_HEADINGS = [
  "Key (system-serial)",
  "Quotation",
  "Contractor",
  "Contractor serial",
  "System (GS / OD)",
  "Agreement ID",
  "Unit",
  "Stream",
  "PM",
  "PM progress now",
  "Case status",
];

export const REVIEW_WIDTHS = [18, 12, 34, 16, 14, 13, 14, 16, 24, 15, 14];

/** The column of the progress, as a fraction formatted as a percentage. */
export const REVIEW_PROGRESS_COLUMN = 9;

const status = (value: string | null): string | null =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ") : null;

/** The sheet as rows of cells: the headings, then a line an agreement. */
export function reviewGrid(lines: ReviewLine[]): Cell[][] {
  return [
    REVIEW_HEADINGS,
    ...lines.map((l): Cell[] => [
      l[0],
      l[1],
      l[2],
      // a serial of digits is written as a number, so a lookup on numbers finds it
      /^\d+$/.test(l[3]) ? Number(l[3]) : l[3],
      l[4],
      l[5],
      l[6],
      l[7] ? (STREAMS[l[7]] ?? l[7]) : "Stream not set",
      l[8],
      Math.round(Number(l[9]) * 10000) / 10000,
      status(l[10]),
    ]),
  ];
}

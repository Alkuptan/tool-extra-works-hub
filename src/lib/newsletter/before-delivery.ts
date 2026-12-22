/**
 * The Before Delivery newsletter's own page (plan 064): the After Delivery
 * design, with the items the owner's monthly example shows instead.
 *
 * Read by the on-screen page and the PowerPoint alike, so the two cannot
 * disagree. A Before Delivery newsletter frozen before plan 064 has no
 * `monthly` mark and keeps the page it was sent with.
 */

import { formatFooterDate } from "./dates";
import type { LeftColumnLayout, NewsletterTheme } from "./theme";
import type { NewsletterView } from "./view-model";

/** The footer of every Before Delivery newsletter: it goes out once a month. */
export const BD_FOOTER_LABEL = "Monthly Newsletter";

/** One more line in the info box (Unit Delivery Date) needs this much height. */
const DELIVERY_LINE_HEIGHT = 28;

type BdView = Pick<NewsletterView, "beforeDelivery">;

export function isMonthlyPage(view: BdView): boolean {
  return Boolean(view.beforeDelivery?.monthly);
}

/** The theme the page is stacked from: the info box grows by its fourth line. */
export function themeForView(theme: NewsletterTheme, view: BdView): NewsletterTheme {
  if (!isMonthlyPage(view)) return theme;
  return {
    ...theme,
    boxes: { ...theme.boxes, infoBox: theme.boxes.infoBox + DELIVERY_LINE_HEIGHT },
  };
}

/** "1,940,880 LE", or "122,263 $" on a Before Delivery page invoiced in dollars. */
export function formatQuotationAmount(
  view: Pick<NewsletterView, "beforeDelivery" | "quotationAmount">,
): string {
  const usd = view.beforeDelivery?.monthly ? view.beforeDelivery.amountUsd : null;
  if (typeof usd === "number") return `${Math.round(usd).toLocaleString("en-US")} $`;
  return `${view.quotationAmount.toLocaleString("en-US")} LE`;
}

/** "December 24, 2025" for the info box, or a dash. */
export function deliveryDateLine(view: BdView): string {
  const date = view.beforeDelivery?.contractualDelivery;
  if (!date) return "—";
  // "24 December 2025" → "December 24, 2025", the owner's example.
  const [day, month, year] = formatFooterDate(date).split(" ");
  return `${month} ${Number(day)}, ${year}`;
}

/**
 * The day on the monthly page's "Planned Finish date" card: the unit's
 * delivery date, the same day as the info box and the schedule's line, never
 * the quotations' own planned finish.
 */
export function monthlyFinishDate(view: BdView): Date | null {
  return view.beforeDelivery?.contractualDelivery ?? null;
}

/** The line on the time schedule at the unit's delivery date. */
export const HANDING_OVER_LABEL = "Unit Handing Over";
/** The line's colour: the green of the owner's example. */
export const MARKER_COLOUR = "#70AD47";
export const MARKER_LABEL_WIDTH = 110;

/** The day the time schedule marks, and its words; nothing on other pages. */
export function scheduleMarker(view: BdView): { date: Date | null; label?: string } {
  const date = isMonthlyPage(view) ? (view.beforeDelivery?.contractualDelivery ?? null) : null;
  return date ? { date, label: HANDING_OVER_LABEL } : { date: null };
}

/**
 * Where the monthly page puts the boxes under the amount: the status and the
 * planned finish side by side, the progress dial under them down to the
 * column's foot (its figure under the clock, not over it), and the Area of Concern beside both.
 */
export function monthlyLeftBoxes(column: LeftColumnLayout) {
  const { colA, colB, cardRow, statusRow, metricsRow } = column;
  const gap = statusRow.y - (cardRow.y + cardRow.height);
  const tileGap = 12;
  const tileWidth = (colA.width - tileGap) / 2;
  const rowY = cardRow.y;
  const rowHeight = cardRow.height;
  const dialY = rowY + rowHeight + gap;
  const dialHeight = column.bottom - dialY;
  // The clock artwork (86 tall) on top and the figure (40 tall) under it, apart,
  // the two centred above the label; both grow or shrink with the box.
  const labelSpace = 30;
  const figureGap = 8;
  const dialScale = Math.min(1.3, Math.max(0.6, (dialHeight - labelSpace - 10 - figureGap) / 126));
  const stackHeight = 126 * dialScale + figureGap;
  const artTop = Math.max(8, (dialHeight - labelSpace - stackHeight) / 2);
  const figureTop = artTop + 86 * dialScale + figureGap;
  return {
    status: { x: colA.x, y: rowY, width: tileWidth, height: rowHeight },
    finish: { x: colA.x + tileWidth + tileGap, y: rowY, width: tileWidth, height: rowHeight },
    dial: {
      x: colA.x,
      y: dialY,
      width: colA.width,
      height: dialHeight,
      scale: dialScale,
      artTop,
      /** The artwork's left edge in the box: it sits in the middle. */
      artLeft: (colA.width - 78 * dialScale) / 2,
      /** The figure sits under the artwork, not over it. */
      figureTop,
      figureHeight: 40 * dialScale,
    },
    concern: { x: colB.x, y: rowY, width: colB.width, height: column.bottom - rowY },
  };
}

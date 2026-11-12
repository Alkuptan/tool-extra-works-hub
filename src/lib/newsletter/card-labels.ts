/**
 * The words on the date cards and the third panel, shared by the on-screen
 * newsletter and the PowerPoint so they can never disagree.
 *
 * After Delivery: Start Date ❯ Finish Date, and Duration in calendar days.
 * Before Delivery (docs/SPEC.md thing 17): Start Date ❯ Expected Finish, and
 * the unit's contractual Delivery date in the third panel.
 */

import { formatCardDay, formatCardMonthYear } from "./dates";
import type { NewsletterView } from "./view-model";

type CardView = Pick<NewsletterView, "beforeDelivery" | "durationDays">;

export function finishCardLabel(view: CardView): string {
  return view.beforeDelivery ? "Expected Finish" : "Finish Date";
}

export function thirdPanel(view: CardView): { heading: string; value: string; unit: string } {
  if (view.beforeDelivery) {
    const date = view.beforeDelivery.contractualDelivery;
    return {
      heading: "Delivery",
      value: date ? formatCardDay(date) : "—",
      unit: date ? formatCardMonthYear(date) : "",
    };
  }
  return {
    heading: "Duration",
    value: view.durationDays === null ? "—" : String(view.durationDays),
    unit: "Calendar Days",
  };
}

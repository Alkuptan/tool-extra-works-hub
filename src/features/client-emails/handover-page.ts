/**
 * The handover page (plan 064 step 3): a one-page picture for the work
 * handover email, in the After Delivery newsletter's photo design.
 *
 * Built from the cases the email hands over and the photos the PM picks on
 * their own computer; nothing is stored. Free of server-only code: the Client
 * emails tab builds it in the browser.
 */

import { fromIsoDate } from "@/lib/newsletter/dates";
import { buildNewsletterView, type NewsletterView } from "@/lib/newsletter/view-model";

export const HANDOVER_FOOTER_LABEL = "Work Handover";
/** The photo design holds up to six. */
export const HANDOVER_MAX_PHOTOS = 6;

export interface HandoverPageCase {
  quotation: string;
  scope: string;
  /** Total with VAT, in LE. */
  amountEgp: number;
  /** YYYY-MM-DD the works started (actual, else planned); null when unknown. */
  start: string | null;
}

export function handoverPageView(input: {
  unit: string;
  /** As the email greets them: "Mr. Mohamed Idris". */
  clientLine: string;
  pmName: string;
  cases: readonly HandoverPageCase[];
  /** YYYY-MM-DD the works were completed: the finish date and the page's date. */
  completion: string;
  photos: readonly { url: string; description: string }[];
  /** Lines for the Area of Concern box; empty hides nothing but prints none. */
  notes: readonly string[];
}): NewsletterView {
  const finish = fromIsoDate(input.completion) ?? new Date();
  return buildNewsletterView({
    unit: {
      displayName: input.unit,
      clientName: input.clientLine || null,
      concernsOverride: input.notes.map((n) => n.trim()).filter(Boolean),
      stageOverride: "handover",
    },
    quotations: input.cases.map((c) => ({
      quoteNumber: c.quotation,
      invoiceValue: c.amountEgp,
      scopeOfWork: c.scope,
      progress: 1,
      plannedStartDate: c.start ? fromIsoDate(c.start) : null,
      maxContractualDate: finish,
      projectStatus: "Completed",
      assignedPm: input.pmName || null,
      notes: null,
    })),
    photos: input.photos.slice(0, HANDOVER_MAX_PHOTOS),
    footerLabel: HANDOVER_FOOTER_LABEL,
    footerDate: finish,
  });
}

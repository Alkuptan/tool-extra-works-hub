import "server-only";
import { newsletterToday, toIsoDate } from "@/lib/newsletter/dates";
import { isMonthlyNewsletter, newsletterDue, sentDay } from "@/lib/newsletter/due";
import { log } from "@/lib/log";
import { listFilteredUnits } from "./list";

/** A unit's newsletter as the Emails screen lists it, due or sent. */
export interface NewsletterStatusRow {
  unitId: string;
  unitCode: string;
  displayName: string;
  clientName: string | null;
  pm: string | null;
  /** Due rows: days past the due day; null when no newsletter was ever sent. */
  daysWaiting: number | null;
  /** Due rows: the day it became due; null when none was ever sent. */
  dueOn: string | null;
  /** Due rows: the latest newsletter sent. Sent rows: the day this one was sent. */
  sentOn: string | null;
}

/**
 * Due: every unit that can produce a newsletter (work started, not finished,
 * not on hold) whose latest sent newsletter is 14 days old or more (Before
 * Delivery: a month old or more), or that never had one. Sent: every newsletter recorded as sent, one row per send.
 * RLS decides which units the caller sees.
 */
export async function listNewsletterStatus(state: "due" | "sent"): Promise<NewsletterStatusRow[]> {
  const today = toIsoDate(newsletterToday());
  if (state === "due") {
    const { units } = await listFilteredUnits({});
    return units.flatMap((row) => {
      if (!row.needsNewsletter) return [];
      const due = newsletterDue(row.lastSent, today, isMonthlyNewsletter(row.unit.delivery));
      if (!due.isDue) return [];
      return [
        {
          unitId: row.unit.id,
          unitCode: row.unit.unit_code,
          displayName: row.unit.display_name,
          clientName: row.unit.client_name,
          pm: row.unit.assigned_pm,
          daysWaiting: due.daysWaiting,
          dueOn: due.dueOn,
          sentOn: row.lastSent ? sentDay(row.lastSent) : null,
        },
      ];
    });
  }
  const { units } = await listFilteredUnits({ done: "1" });
  return units.flatMap((row) =>
    (row.unit.edition_units ?? [])
      .filter((link) => link.sent_at !== null)
      .map((link) => ({
        unitId: row.unit.id,
        unitCode: row.unit.unit_code,
        displayName: row.unit.display_name,
        clientName: row.unit.client_name,
        pm: row.unit.assigned_pm,
        daysWaiting: null,
        dueOn: null,
        sentOn: sentDay(link.sent_at as string),
      })),
  );
}

/**
 * How many newsletters are due, for the number beside Emails in the menu.
 * Never throws: the menu must not break a page; a failure counts as none.
 */
export async function countDueNewsletters(): Promise<number> {
  try {
    return (await listNewsletterStatus("due")).length;
  } catch (error) {
    log.error("Counting the newsletters due failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return 0;
  }
}

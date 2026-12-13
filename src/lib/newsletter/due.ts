/**
 * When a unit's next newsletter is due (plan 034).
 *
 * An After Delivery newsletter is bi-weekly: the next one is due 14 days after
 * the latest one recorded as sent. A Before Delivery newsletter is monthly
 * (plan 064): due on the same day of the next month. A unit that never had
 * one sent is due now.
 */

export const NEWSLETTER_EVERY_DAYS = 14;

const DAY = 86_400_000;
const cairoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The calendar day in Cairo of a recorded moment, as YYYY-MM-DD. */
export function sentDay(sentAt: string): string {
  return cairoDay.format(new Date(sentAt));
}

export interface NewsletterDue {
  /** YYYY-MM-DD the next newsletter is due; null when none was ever sent. */
  dueOn: string | null;
  /** True from the due day onwards, and when none was ever sent. */
  isDue: boolean;
  /** Days past the due day (0 on the day); null when none was ever sent. */
  daysWaiting: number | null;
}

/** The same day of the next month; the 31st of a shorter month is its last day. */
function monthLater(day: number): number {
  const d = new Date(day);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), Math.min(d.getUTCDate(), last));
}

/** True for a unit whose newsletter goes out once a month. */
export function isMonthlyNewsletter(delivery: string | null | undefined): boolean {
  return delivery === "before_delivery";
}

/** `today` is the Cairo calendar day, as YYYY-MM-DD. */
export function newsletterDue(
  lastSentAt: string | null,
  today: string,
  /** Before Delivery: a month after the last one, not 14 days. */
  monthly = false,
): NewsletterDue {
  if (!lastSentAt) return { dueOn: null, isDue: true, daysWaiting: null };
  const sent = Date.parse(`${sentDay(lastSentAt)}T00:00:00Z`);
  const due = monthly ? monthLater(sent) : sent + NEWSLETTER_EVERY_DAYS * DAY;
  const now = Date.parse(`${today}T00:00:00Z`);
  const waited = Math.round((now - due) / DAY);
  return {
    dueOn: new Date(due).toISOString().slice(0, 10),
    isDue: waited >= 0,
    daysWaiting: waited >= 0 ? waited : null,
  };
}

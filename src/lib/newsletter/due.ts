/**
 * When a unit's next newsletter is due (plan 034).
 *
 * Every newsletter is bi-weekly: the next one is due 14 days after the latest
 * one recorded as sent. A unit that never had one sent is due now.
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

/** `today` is the Cairo calendar day, as YYYY-MM-DD. */
export function newsletterDue(lastSentAt: string | null, today: string): NewsletterDue {
  if (!lastSentAt) return { dueOn: null, isDue: true, daysWaiting: null };
  const sent = Date.parse(`${sentDay(lastSentAt)}T00:00:00Z`);
  const due = sent + NEWSLETTER_EVERY_DAYS * DAY;
  const now = Date.parse(`${today}T00:00:00Z`);
  const waited = Math.round((now - due) / DAY);
  return {
    dueOn: new Date(due).toISOString().slice(0, 10),
    isDue: waited >= 0,
    daysWaiting: waited >= 0 ? waited : null,
  };
}

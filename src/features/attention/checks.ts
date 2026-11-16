/**
 * What an open works case still needs. Pure: the page reads the open cases
 * once and these rules sort them into lists, so the rules are unit-tested and
 * the same for every role (a PM simply gets only their own cases to check).
 */

export type AttentionCase = {
  id: string;
  case_ref: string | null;
  unit_code: string | null;
  quotation_id: number | null;
  stream: string | null;
  scope_of_work: string | null;
  service: string | null;
  status: string;
  pm_names: string | null;
  client_email: string | null;
  contractual_duration_days: number | null;
  duration_days: number | null;
  invoice_paid_on: string | null;
  amount_before_vat_egp: number | null;
  poc_current: number | null;
  poc_week_start: string | null;
  schedule_status: string | null;
  max_contractual: string | null;
  placeholder_invoice_number: boolean | null;
};

/** Progress older than this many days on a case in progress counts as stale. */
export const STALE_DAYS = 30;

export const ATTENTION_CHECKS = [
  {
    key: "no_pm",
    label: "No PM",
    why: "Nobody holds the case, so nobody updates it.",
    fix: "All cases: click the PM of the row, or use Edit in bulk.",
  },
  {
    key: "not_set_up",
    label: "No stream or scope",
    why: "A new invoice that has not been set up: it cannot be assigned or scheduled.",
    fix: "Edit in bulk: choose After or Before Delivery and type the scope.",
  },
  {
    key: "no_contractual_duration",
    label: "No contractual duration",
    why: "Without the period agreed with the client there is no contractual finish, target or schedule colour.",
    fix: "Edit in bulk: Contractual days.",
  },
  {
    key: "no_planned_duration",
    label: "No planned duration",
    why: "Without the PM's own duration there is no planned finish or PM target.",
    fix: "Edit in bulk: Planned days.",
  },
  {
    key: "stale_progress",
    label: `Progress older than ${STALE_DAYS} days`,
    why: "In progress, but the progress figure has not been updated for over a month.",
    fix: "The PM types the current progress on My cases.",
  },
  {
    key: "delayed",
    label: "Past the contractual finish",
    why: "The contractual finish has passed and the work is not complete.",
    fix: "Update the progress, or ask for a new finish date on the case.",
  },
  {
    key: "at_100",
    label: "At 100%, not completed",
    why: "The work is done but the handover email has not been marked sent, so the case is still open.",
    fix: "The case page, Client emails: send the handover email and mark it sent.",
  },
  {
    key: "no_client_email",
    label: "No client email",
    why: "The welcome, handover and newsletter emails have nobody to go to.",
    fix: "Units: Client names and emails (the template), or the unit's own page.",
  },
  {
    key: "no_paid_date",
    label: "No invoice paid date",
    why: "The planned start is counted from the paid date.",
    fix: "Edit in bulk: Invoice paid on.",
  },
  {
    key: "placeholder",
    label: "Placeholder invoice number",
    why: "Added by hand without an invoice number; it will not match an iGouna import.",
    fix: "Import the iGouna report that carries the invoice, then cancel the placeholder case.",
  },
] as const;

export type AttentionKey = (typeof ATTENTION_CHECKS)[number]["key"];

/** Whole days between an ISO date and today (both as calendar days). */
function daysSince(isoDate: string, today: string): number {
  return Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${isoDate}T00:00:00Z`)) / 86_400_000,
  );
}

/** Which checks one open works case fails. `today` is the Cairo date, YYYY-MM-DD. */
export function attentionFor(c: AttentionCase, today: string): AttentionKey[] {
  const found: AttentionKey[] = [];
  const running = c.status === "in_progress" || c.status === "not_started";
  const poc = Number(c.poc_current ?? 0);
  if (!c.pm_names) found.push("no_pm");
  if (!c.stream || !(c.scope_of_work ?? "").trim()) found.push("not_set_up");
  if (!c.contractual_duration_days) found.push("no_contractual_duration");
  if (!c.duration_days) found.push("no_planned_duration");
  if (
    c.status === "in_progress" &&
    poc < 1 &&
    (!c.poc_week_start || daysSince(c.poc_week_start, today) > STALE_DAYS)
  ) {
    found.push("stale_progress");
  }
  if (running && poc < 1 && c.schedule_status === "delayed") found.push("delayed");
  if (running && poc >= 1) found.push("at_100");
  if (!(c.client_email ?? "").trim()) found.push("no_client_email");
  if (!c.invoice_paid_on) found.push("no_paid_date");
  if (c.placeholder_invoice_number) found.push("placeholder");
  return found;
}

/** Every check with the cases that fail it, in the order above. */
export function sortIntoLists<T extends AttentionCase>(
  cases: T[],
  today: string,
): { key: AttentionKey; cases: T[] }[] {
  const lists = new Map<AttentionKey, T[]>(ATTENTION_CHECKS.map((check) => [check.key, []]));
  for (const c of cases) {
    for (const key of attentionFor(c, today)) lists.get(key)?.push(c);
  }
  return ATTENTION_CHECKS.map((check) => ({ key: check.key, cases: lists.get(check.key) ?? [] }));
}

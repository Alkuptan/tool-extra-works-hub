/**
 * The hub of due actions: what an open works case still needs, and whose
 * move it is (the PM's or the admin's).
 *
 * The screen takes its boxes from the database (`due_actions`, 0064, plan
 * 061), which holds the same rules: `attentionFor` below is their tested
 * wording. Change a rule in both, and in `due_actions.test.sql`.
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
  /** Client emails due now on this case (from case_email_status). */
  emails_due?: ("welcome" | "handover")[];
  /** A date / hold request on this case waits for the admin's decision. */
  request_waiting?: boolean;
};

/** Whose move a due action is. */
export type ActionOwner = "pm" | "admin";

/** Progress older than this many days on a case in progress counts as stale. */
export const STALE_DAYS = 30;

export const ATTENTION_CHECKS = [
  {
    key: "no_pm",
    owner: "admin",
    label: "No PM",
    why: "Nobody holds the case, so nobody updates it.",
    fix: "All cases: click the PM of the row, or use Edit in bulk.",
  },
  {
    key: "not_set_up",
    owner: "admin",
    label: "No stream or scope",
    why: "A new invoice that has not been set up: it cannot be assigned or scheduled.",
    fix: "Edit in bulk: choose After or Before Delivery and type the scope.",
  },
  {
    key: "no_contractual_duration",
    owner: "admin",
    label: "No contractual duration",
    why: "Without the period agreed with the client there is no contractual finish, target or schedule colour.",
    fix: "Edit in bulk: Contractual days.",
  },
  {
    key: "no_planned_duration",
    owner: "admin",
    label: "No planned duration",
    why: "Without the PM's own duration there is no planned finish or PM target. Before Delivery cases are not listed: they follow the unit's delivery.",
    fix: "Edit in bulk: Planned days.",
  },
  {
    key: "stale_progress",
    owner: "pm",
    label: `Progress older than ${STALE_DAYS} days`,
    why: "In progress, but the progress figure has not been updated for over a month.",
    fix: "The PM types the current progress on My cases.",
  },
  {
    key: "delayed",
    owner: "pm",
    label: "Past the contractual finish",
    why: "The contractual finish has passed and the work is not complete.",
    fix: "Update the progress, or ask for a new finish date on the case.",
  },
  {
    key: "at_100",
    owner: "pm",
    label: "At 100%, not completed",
    why: "The progress is 100% but the case is still open (a figure that came from a planning sheet). Saving 100% on the case page completes it.",
    fix: "The case page, Client emails: send the handover email and mark it sent.",
  },
  {
    key: "welcome_email_due",
    owner: "pm",
    label: "Welcome email to send",
    why: "The case was given to its first PM and the client has not had the welcome email. A case handed over from another PM is not listed.",
    fix: "The case page, Client emails: open it in Outlook, send it, then Mark as sent.",
  },
  {
    key: "handover_email_due",
    owner: "pm",
    label: "Handover email to send",
    why: "The work reached 100% and the handover email has not been marked sent.",
    fix: "The case page, Client emails: send the handover email and mark it sent. That completes the case.",
  },
  {
    key: "request_waiting",
    owner: "admin",
    label: "Request to decide",
    why: "The PM asked for a new finish date, a hold or a resume, and it waits for a decision.",
    fix: "Requests: approve or refuse it.",
  },
  {
    key: "no_client_email",
    owner: "admin",
    label: "No client email",
    why: "The welcome, handover and newsletter emails have nobody to go to.",
    fix: "Open the case and press Add client email (or the same button on the unit's newsletter page). For many at once: Units, Client names and emails (the template).",
  },
  {
    key: "no_paid_date",
    owner: "admin",
    label: "No invoice paid date",
    why: "The planned start is counted from the paid date. Before Delivery cases are not listed.",
    fix: "Edit in bulk: Invoice paid on.",
  },
  {
    key: "placeholder",
    owner: "admin",
    label: "Placeholder invoice number",
    why: "Added by hand without an invoice number; it will not match an iGouna import.",
    fix: "Import the iGouna report that carries the invoice, then cancel the placeholder case.",
  },
] as const;

export type AttentionKey = (typeof ATTENTION_CHECKS)[number]["key"];

/**
 * Newsletters due: a list of UNITS, not cases (a unit's newsletter covers all
 * its cases), so it sits beside the checks above and is not one of them.
 */
export const NEWSLETTER_CHECK = {
  key: "newsletter_due",
  owner: "pm",
  label: "Newsletter to send",
  why: "The unit has work under way and its last newsletter was sent 14 days ago or more (Before Delivery: a month ago or more), or it never had one.",
  fix: "Open the unit's newsletter page, prepare the newsletter, send it and mark it sent.",
} as const;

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
  // Before Delivery works follow the unit's delivery, not a planned start of
  // their own: no planned duration or paid date is asked of them.
  const beforeDelivery = c.stream === "before_delivery";
  if (!c.duration_days && !beforeDelivery) found.push("no_planned_duration");
  if (
    c.status === "in_progress" &&
    poc < 1 &&
    (!c.poc_week_start || daysSince(c.poc_week_start, today) > STALE_DAYS)
  ) {
    found.push("stale_progress");
  }
  if (running && poc < 1 && c.schedule_status === "delayed") found.push("delayed");
  if (running && poc >= 1) found.push("at_100");
  if (c.emails_due?.includes("welcome")) found.push("welcome_email_due");
  if (c.emails_due?.includes("handover")) found.push("handover_email_due");
  if (c.request_waiting) found.push("request_waiting");
  if (!(c.client_email ?? "").trim()) found.push("no_client_email");
  if (!c.invoice_paid_on && !beforeDelivery) found.push("no_paid_date");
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

/**
 * Where a row of a list opens: the place the action is done, not always the
 * case's general page. `forPm` is the signed-in PM looking at their own cases.
 */
export function actionHref(
  key: AttentionKey,
  c: Pick<AttentionCase, "id" | "case_ref">,
  forPm: boolean,
): string {
  switch (key) {
    case "welcome_email_due":
    case "handover_email_due":
    case "at_100":
      return `/cases/${c.id}?tab=emails`;
    case "stale_progress":
      // the PM types progress on My cases; anyone else reads the updates
      return forPm && c.case_ref
        ? `/cases?q=${encodeURIComponent(c.case_ref)}`
        : `/cases/${c.id}?tab=updates`;
    case "delayed":
      return `/cases/${c.id}?tab=updates`;
    default:
      return `/cases/${c.id}`;
  }
}

/** The checks one kind of person acts on, in the order above. */
export function checksOwnedBy(owner: ActionOwner) {
  return ATTENTION_CHECKS.filter((check) => check.owner === owner);
}

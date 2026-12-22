/**
 * The admin's weekly update (0084): the files to upload at the start of each
 * week, and whether each one came in since the week began. The week starts on
 * Sunday, by El Gouna's calendar. Nothing is stored: the last upload of each
 * file is read from the two upload histories (`weekly_update_status`).
 */

export const WEEKLY_FILES = [
  { key: "sales", label: "All Sales workbook", where: "/units/import", place: "Units" },
  { key: "inventory", label: "Inventory sheet", where: "/units/import", place: "Units" },
  { key: "readiness", label: "Ready Units (readiness)", where: "/units/import", place: "Units" },
  {
    key: "gs_quotations",
    label: "Quotations, Gouna Services (After Delivery)",
    where: "/import",
    place: "Import",
  },
  {
    key: "gs_agreements",
    label: "Agreements, Gouna Services (After Delivery)",
    where: "/import",
    place: "Import",
  },
  {
    key: "re_quotations",
    label: "Quotations, OD Real Estate (Before Delivery)",
    where: "/import",
    place: "Import",
  },
  {
    key: "re_agreements",
    label: "Agreements, OD Real Estate (Before Delivery)",
    where: "/import",
    place: "Import",
  },
] as const;

export type WeeklyKey = (typeof WEEKLY_FILES)[number]["key"];
export type WeeklyStatus = Partial<Record<WeeklyKey, string | null>>;

const cairoDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" });

/** The calendar day in El Gouna, as YYYY-MM-DD. */
function dayOf(moment: Date): string {
  return cairoDay.format(moment);
}

/** The Sunday the week of `now` started on, as YYYY-MM-DD (El Gouna's calendar). */
export function weekStart(now: Date): string {
  const today = new Date(`${dayOf(now)}T00:00:00Z`);
  today.setUTCDate(today.getUTCDate() - today.getUTCDay());
  return today.toISOString().slice(0, 10);
}

export type WeeklyLine = {
  key: WeeklyKey;
  label: string;
  where: string;
  place: string;
  /** The day of the last upload (YYYY-MM-DD), or null: never. */
  last: string | null;
  due: boolean;
};

/** Each file with its last upload and whether it is still due this week. */
export function weeklyLines(status: WeeklyStatus, now: Date): WeeklyLine[] {
  const start = weekStart(now);
  return WEEKLY_FILES.map((file) => {
    const at = status[file.key];
    const moment = at ? new Date(at) : null;
    const last = moment && !Number.isNaN(moment.getTime()) ? dayOf(moment) : null;
    return { ...file, last, due: last === null || last < start };
  });
}

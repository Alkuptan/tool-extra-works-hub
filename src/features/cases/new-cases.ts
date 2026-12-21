// The bell in the header (plan 080): the cases added to the register in the
// last two weeks, a week at a time. Pure: the bell and the unit test read it.

/** A newly added case as the bell lists it: plain values only. */
export type NewCase = {
  id: string;
  ref: string;
  unit: string | null;
  client: string | null;
  zone: string | null;
  stream: string | null;
  /** When the case was added to the register. */
  addedAt: string;
};

/** How far back the bell looks, and how many cases it is handed at most. */
export const NEW_CASE_DAYS = 14;
export const NEW_CASE_MOST = 300;
/** How many lines a week shows before "and N more". */
export const NEW_CASE_SHOWN = 60;

const DAY = 86_400_000;

/** The cases of the last 7 days, and of the 7 days before. */
export function byWeek(
  cases: NewCase[],
  now: number,
): { thisWeek: NewCase[]; lastWeek: NewCase[] } {
  const thisWeek: NewCase[] = [];
  const lastWeek: NewCase[] = [];
  for (const one of cases) {
    const age = now - Date.parse(one.addedAt);
    if (!(age < NEW_CASE_DAYS * DAY)) continue;
    (age < 7 * DAY ? thisWeek : lastWeek).push(one);
  }
  return { thisWeek, lastWeek };
}

/**
 * The number on the bell: the cases added since the person last opened it;
 * for someone who never opened it, the cases of the last 7 days.
 */
export function unseenCount(cases: NewCase[], seenAt: number | null, now: number): number {
  const from = seenAt ?? now - 7 * DAY;
  return cases.filter((one) => Date.parse(one.addedAt) > from).length;
}

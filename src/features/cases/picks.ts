/**
 * A filter of the cases list that takes several values, as a spreadsheet's
 * tick list does (plan 088). The address carries it as text:
 *   `a|b`   only these,
 *   `!a|b`  everything except these,
 * and `none` stands for the cases with nothing in that column. Pure: the
 * schema, the query and the tick list read the same text.
 */
export type Picked = { not: boolean; values: string[] };

export const PICK_SEPARATOR = "|";
export const PICK_NONE = "none";

/** The text of the address as a pick; null when it names nothing. */
export function readPick(text: string | undefined | null): Picked | null {
  if (!text) return null;
  const not = text.startsWith("!");
  const values = [
    ...new Set(
      (not ? text.slice(1) : text)
        .split(PICK_SEPARATOR)
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  return values.length === 0 ? null : { not, values };
}

/**
 * The text for what is ticked out of `all`: nothing when every value is
 * ticked (no filter), otherwise the shorter of "only these" and "all but
 * these". "All but" also keeps the values that turn up later.
 */
export function writePick(all: string[], ticked: ReadonlySet<string>): string {
  const on = all.filter((value) => ticked.has(value));
  const off = all.filter((value) => !ticked.has(value));
  if (off.length === 0 || on.length === 0) return "";
  return on.length <= off.length ? on.join(PICK_SEPARATOR) : `!${off.join(PICK_SEPARATOR)}`;
}

/** What is ticked out of `all` for a pick: everything when there is none. */
export function tickedOf(
  all: string[],
  pick: Picked | null,
  same = (a: string, b: string) => a === b,
) {
  if (!pick) return new Set(all);
  const named = (value: string) => pick.values.some((one) => same(one, value));
  return new Set(all.filter((value) => named(value) !== pick.not));
}

/** One value on its own, the way a button of the page sets it. */
export function isOnly(text: string | undefined, value: string): boolean {
  return text === value;
}

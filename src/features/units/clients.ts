/**
 * The client template of the Units page: one row per unit — Unit, Client
 * name, Client emails. Downloaded filled with what the tool has, edited in
 * Excel, uploaded back. Pure helpers, so the comparison is unit-tested.
 */

export type ClientRow = {
  unitCode: string;
  clientName: string;
  clientEmails: string;
  /** True when the unit has its own client; false when the row shows iGouna's. */
  own?: boolean;
};

export const TEMPLATE_HEADINGS = ["Unit", "Client name", "Client emails"] as const;

const EMAIL = /^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$/;
const key = (value: string) => value.trim().toLocaleLowerCase();

/** "a@x.com ;b@y.com" → "a@x.com; b@y.com". */
export function tidyEmails(text: string): string {
  return text
    .split(/[;,\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join("; ");
}

export function badEmails(text: string): string[] {
  return tidyEmails(text)
    .split("; ")
    .filter((address) => address && !EMAIL.test(address));
}

/** Rows of an uploaded sheet (first row = headings), by heading name. */
export function readTemplate(sheet: unknown[][]): { rows: ClientRow[]; problem: string | null } {
  const head = (sheet[0] ?? []).map((cell) => key(String(cell ?? "")));
  const at = (name: string) => head.indexOf(key(name));
  const [u, n, e] = TEMPLATE_HEADINGS.map(at);
  if (u < 0 || n < 0 || e < 0) {
    return {
      rows: [],
      problem: `The file needs the headings ${TEMPLATE_HEADINGS.join(", ")} in its first row.`,
    };
  }
  const rows: ClientRow[] = [];
  for (const line of sheet.slice(1)) {
    const unitCode = String(line[u] ?? "").trim();
    if (!unitCode) continue;
    rows.push({
      unitCode,
      clientName: String(line[n] ?? "").trim(),
      clientEmails: tidyEmails(String(line[e] ?? "")),
    });
  }
  return { rows, problem: null };
}

export type ClientChange = ClientRow & { was: { clientName: string; clientEmails: string } };

/**
 * What an upload would change. A row equal to what the tool already shows is
 * left alone (so an untouched iGouna name is not turned into the unit's own);
 * a row that differs becomes the unit's client.
 */
export function compareTemplate(
  current: ClientRow[],
  uploaded: ClientRow[],
): {
  changes: ClientChange[];
  unknown: string[];
  invalid: { unitCode: string; emails: string[] }[];
} {
  const byUnit = new Map(current.map((row) => [key(row.unitCode), row]));
  const changes: ClientChange[] = [];
  const unknown: string[] = [];
  const invalid: { unitCode: string; emails: string[] }[] = [];
  const seen = new Set<string>();
  for (const row of uploaded) {
    const k = key(row.unitCode);
    if (seen.has(k)) continue;
    seen.add(k);
    const now = byUnit.get(k);
    if (!now) {
      unknown.push(row.unitCode);
      continue;
    }
    const bad = badEmails(row.clientEmails);
    if (bad.length > 0) {
      invalid.push({ unitCode: row.unitCode, emails: bad });
      continue;
    }
    if (
      row.clientName === now.clientName.trim() &&
      row.clientEmails === tidyEmails(now.clientEmails)
    ) {
      continue;
    }
    changes.push({
      unitCode: now.unitCode,
      clientName: row.clientName,
      clientEmails: row.clientEmails,
      was: { clientName: now.clientName, clientEmails: tidyEmails(now.clientEmails) },
    });
  }
  return { changes, unknown, invalid };
}

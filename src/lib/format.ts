// Fixed locales so server render and client hydration agree on the output.
const egp = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Cairo",
});

export function formatEgp(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : egp.format(value);
}

/** A stored 0–1 fraction as a whole-number percent. */
export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

/** A stored 0–1 progress as typed: "35%", "12.5%" (no trailing zeros). */
export function formatProgress(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(Number(value) * 10000) / 100}%`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormat.format(date);
}

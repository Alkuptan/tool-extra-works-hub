import { formatDate } from "@/lib/format";

/** "Planned start (12 Mar 2026) is", or both dates; null when neither was set by hand. */
export function handSetText(handSet: { start: string | null; finish: string | null }) {
  const parts = [
    handSet.start ? `planned start (${formatDate(handSet.start)})` : null,
    handSet.finish ? `planned finish (${formatDate(handSet.finish)})` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return null;
  const text = parts.join(" and ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${parts.length === 1 ? "is" : "are"}`;
}

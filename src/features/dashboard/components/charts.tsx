import { formatEgp } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function short(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(0)}k`;
  return String(Math.round(value));
}

/**
 * Twelve months of an actual against a target, as paired bars. Drawn with plain
 * elements (no chart library); every bar carries its exact figure on hover.
 */
export function MonthlyBars({
  title,
  actual,
  target,
  actualLabel = "Actual",
  targetLabel = "Target",
  money = true,
}: {
  title: string;
  actual: (number | null)[];
  target?: (number | null)[];
  actualLabel?: string;
  targetLabel?: string;
  money?: boolean;
}) {
  const max = Math.max(1, ...actual.map((v) => v ?? 0), ...(target ?? []).map((v) => v ?? 0));
  const totalActual = actual.reduce<number>((s, v) => s + (v ?? 0), 0);
  const totalTarget = target?.reduce<number>((s, v) => s + (v ?? 0), 0);
  const fmt = (v: number) => (money ? `EGP ${formatEgp(v)}` : String(v));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">
          <span className="mr-1 inline-block size-2 rounded-sm bg-primary align-middle" />
          {actualLabel} {money ? short(totalActual) : totalActual}
          {target ? (
            <>
              <span className="ml-3 mr-1 inline-block size-2 rounded-sm bg-muted-foreground/30 align-middle" />
              {targetLabel} {money ? short(totalTarget ?? 0) : totalTarget}
            </>
          ) : null}
        </p>
      </div>
      <div className="flex h-40 items-end gap-1">
        {MONTHS.map((label, i) => {
          const a = actual[i] ?? null;
          const t = target?.[i] ?? null;
          return (
            <div key={label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-0.5">
                <div
                  className="w-1/2 max-w-4 rounded-t-sm bg-primary"
                  style={{ height: `${((a ?? 0) / max) * 100}%` }}
                  title={`${label}: ${actualLabel} ${a === null ? "—" : fmt(a)}`}
                />
                {target ? (
                  <div
                    className="w-1/2 max-w-4 rounded-t-sm bg-muted-foreground/30"
                    style={{ height: `${((t ?? 0) / max) * 100}%` }}
                    title={`${label}: ${targetLabel} ${t === null ? "—" : fmt(t)}`}
                  />
                ) : null}
              </div>
              <span className="text-[0.65rem] text-muted-foreground">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A ranked list with proportional bars: name, bar, figure. */
export function RankedBars({
  title,
  rows,
  money = true,
  limit = 10,
}: {
  title: string;
  rows: { name: string; value: number; detail?: string }[];
  money?: boolean;
  limit?: number;
}) {
  const shown = rows.slice(0, limit);
  const max = Math.max(1, ...shown.map((r) => r.value));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        {title}
        {rows.length > limit ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            top {limit} of {rows.length}
          </span>
        ) : null}
      </h3>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing to show.</p>
      ) : null}
      {shown.map((r) => (
        <div
          key={r.name}
          className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-sm"
        >
          <span className="truncate" title={r.name}>
            {r.name}
          </span>
          <div className="h-2 rounded-full bg-muted">
            <div
              className="h-2 rounded-full bg-primary"
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
          <span className="text-right tabular-nums" title={r.detail}>
            {money ? short(r.value) : r.value}
          </span>
        </div>
      ))}
    </div>
  );
}

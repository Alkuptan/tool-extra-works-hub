/** When the saved case figures were last worked out and checked (plan 054). */
export type FiguresState = {
  /** When every case was last worked out; null before the first full run. */
  fullAt: string | null;
  /** When the job last ran at all. */
  ranAt: string | null;
  /** The admin asked for everything again and the job has not finished it. */
  redoAsked: boolean;
  /** Cases waiting to be worked out again right now. */
  waiting: number;
  /** The job's last look at a sample against the live calculation. */
  lastCheck: { at: string; drift: number; lookedAt: number } | null;
};

/** The job works every case out once a day; later than this, something stopped. */
export const FIGURES_LATE_HOURS = 26;

export type FiguresHealth = "never" | "late" | "differs" | "ok";

/** One word for the card: what, if anything, the admin should know. */
export function figuresHealth(state: FiguresState, now: Date): FiguresHealth {
  if (!state.fullAt) return "never";
  const hours = (now.getTime() - new Date(state.fullAt).getTime()) / 3_600_000;
  if (hours > FIGURES_LATE_HOURS) return "late";
  if (state.lastCheck && state.lastCheck.drift > 0) return "differs";
  return "ok";
}

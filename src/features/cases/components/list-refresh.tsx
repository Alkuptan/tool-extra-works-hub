"use client";

import { useEffect, useSyncExternalStore, useTransition } from "react";
import { usePathname } from "next/navigation";
import { formatPercent } from "@/lib/format";
import { refreshAfterListSaves } from "../actions";

/** The list is drawn again this long after the last figure saved in it. */
const LIST_REFRESH_MS = 8000;
/** After a move to another screen, the refresh waits this long for the screen to settle. */
const MOVE_SETTLE_MS = 600;

let waiting: ReturnType<typeof setTimeout> | undefined;
/** Set by `ListRefreshOnMove`, which sits in the layout and so is always there. */
let ask: (() => void) | undefined;

/** Ask now for the refresh that is waiting, if one is. */
function refreshNow() {
  if (waiting === undefined) return;
  clearTimeout(waiting);
  waiting = undefined;
  // if the tool is busy the screen simply stays as it is until the next one
  ask?.();
}

/**
 * In the cases list, progress figures are typed one after another: the list
 * is drawn again once, when the person pauses, not after each save (plan 056,
 * DECISIONS 0069). Called by the progress box after a save in the list.
 */
export function refreshListSoon() {
  clearTimeout(waiting);
  waiting = setTimeout(refreshNow, LIST_REFRESH_MS);
}

/**
 * In the layout: when the person moves to another screen while a refresh is
 * still waiting, it is asked for once that screen is up, so a screen the
 * browser had kept shows the saved figures. (Asking while the screen is still
 * changing loses the answer.)
 */
export function ListRefreshOnMove() {
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  useEffect(() => {
    // asked the way a save is, so the screen takes the answer the same way
    ask = () =>
      startTransition(async () => {
        await refreshAfterListSaves().catch(() => {});
      });
    return () => {
      ask = undefined;
    };
  }, [startTransition]);
  useEffect(() => {
    if (waiting === undefined) return;
    const soon = setTimeout(refreshNow, MOVE_SETTLE_MS);
    return () => clearTimeout(soon);
  }, [pathname]);
  return null;
}

// What this browser tab saved, by case: the figure, and the one the screen
// showed then. The row shows the saved figure at once, with no request; when
// the screen itself brings a newer figure, that one is shown again.
const savedHere = new Map<string, { poc: number; over: number | null }>();
const listeners = new Set<() => void>();

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

/** After a save: `poc` is the saved fraction, `over` what the screen showed. */
export function noteSavedFigure(caseId: string, poc: number, over: number | null) {
  savedHere.set(caseId, { poc, over });
  listeners.forEach((tell) => tell());
}

/** The case's progress: what was just saved here, else what the screen has. */
export function useProgressFigure(caseId: string, current: number | null): number | null {
  const saved = useSyncExternalStore(
    subscribe,
    () => savedHere.get(caseId),
    () => undefined,
  );
  const passed = saved !== undefined && saved.over !== current;
  useEffect(() => {
    // the screen has moved on: the note is done with (kept, it could cover a
    // later figure that happens to equal the old one)
    if (passed && savedHere.get(caseId) === saved) savedHere.delete(caseId);
  }, [caseId, passed, saved]);
  return saved && !passed ? saved.poc : current;
}

/** The progress figure of a list row, following a save made in the row. */
export function ProgressFigure({ caseId, current }: { caseId: string; current: number | null }) {
  return formatPercent(useProgressFigure(caseId, current));
}

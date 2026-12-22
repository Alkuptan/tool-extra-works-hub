"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

// The screen a link was just pressed for, until it is up. Kept here, outside
// React, so the tool's link (any of them, anywhere) can set it.
let opening: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

/** A screen kept by the browser is up at once: no skeleton for those. */
const SHOW_AFTER_MS = 120;
/** Never left on: a screen that did not come gives the page back. */
const GIVE_UP_MS = 90_000;

function set(next: string | null) {
  clearTimeout(timer);
  opening = next;
  listeners.forEach((tell) => tell());
}

const never = () => () => {};

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

/** Called by the tool's link when it is pressed for another screen. */
export function screenOpening(pathname: string) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    set(pathname);
    timer = setTimeout(() => set(null), GIVE_UP_MS);
  }, SHOW_AFTER_MS);
}

/**
 * Around every screen, in the layout: the skeleton shows from the press on a
 * link until the screen is up.
 *
 * This takes the place of a `loading.tsx` file (a Suspense boundary around
 * the page). With such a boundary, a screen was often not drawn again after a
 * save on it, although the answer carried the new figures: the Progress card
 * of a case kept the old figure until the page was reopened (2 of 8 saves
 * followed with the boundary, 8 of 8 without; plan 058, DECISIONS 0071). Do
 * not add a `loading.tsx` under `(app)`, nor a Suspense around a whole page.
 *
 * The page on screen is hidden, not taken away, while the skeleton shows: if
 * the other screen never comes, it is back as it was.
 */
export function PageFrame({
  skeleton,
  children,
}: {
  skeleton: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const target = useSyncExternalStore(
    subscribe,
    () => opening,
    () => null,
  );
  // the address changed: the screen is up (or the person went elsewhere)
  useEffect(() => {
    set(null);
  }, [pathname]);
  // On the first load of the address (typed, reloaded, opened from the home
  // screen) the page is drawn by the browser, not also as HTML on the server:
  // the server's answer then costs about what a move inside the tool does
  // (plan 086; the free hosting plan counts that processing, DECISIONS 0068).
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const waiting = target !== null && target !== pathname;
  if (!inBrowser) return <>{skeleton}</>;
  return (
    <>
      <div className={waiting ? "hidden" : "contents"}>{children}</div>
      {waiting ? skeleton : null}
    </>
  );
}

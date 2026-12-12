"use client";

import NextLink from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { screenOpening } from "@/components/shell/page-frame";

/** The path a link leads to, when it is a screen of the tool. */
function pathOf(href: ComponentProps<typeof NextLink>["href"]): string | null {
  const text = typeof href === "string" ? href : (href.pathname ?? null);
  if (!text || !text.startsWith("/")) return null;
  return text.split(/[?#]/)[0] ?? null;
}

/**
 * The tool's link: Next's, without fetching the page in advance.
 *
 * Next fetches every link that scrolls into view. On the cases list that is
 * about a hundred requests to the server for one person opening one screen,
 * and with several people at once it passed what the free hosting plan
 * serves in a minute: everybody got errors (plan 047, DECISIONS 0061). A
 * screen is now asked for when it is clicked, and the press itself shows the
 * screen's skeleton (`PageFrame`, plan 058). Import this, never "next/link".
 */
export default function Link({
  prefetch = false,
  onClick,
  ...props
}: ComponentProps<typeof NextLink>) {
  function pressed(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    // a plain press that opens another screen here (not a new tab, not a download)
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (props.target && props.target !== "_self") return;
    if (props.download !== undefined) return;
    const path = pathOf(props.href);
    if (path && path !== window.location.pathname) screenOpening(path);
  }
  return <NextLink prefetch={prefetch} onClick={pressed} {...props} />;
}

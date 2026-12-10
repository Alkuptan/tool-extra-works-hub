"use client";

import { useEffect, useSyncExternalStore, type ComponentProps } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "@/components/link";

// A list remembers how the person left it (its filters, sort and length, all
// of which the address carries), so coming back from a row opens the same
// list. A convenience kept in the browser tab only: nothing is saved in the
// tool, and without it the plain list opens.

const key = (name: string) => `list:${name}`;
const listeners = new Set<() => void>();

function read(name: string): string {
  try {
    return window.sessionStorage.getItem(key(name)) ?? "";
  } catch {
    return "";
  }
}

function write(name: string, query: string) {
  try {
    if (query) window.sessionStorage.setItem(key(name), query);
    else window.sessionStorage.removeItem(key(name));
  } catch {
    // a private window: the plain list opens, as before
  }
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}

/** The address of the list as it was left ("/cases?q=…"), or the plain one. */
export function useRememberedList(name: string, href: string): string {
  const query = useSyncExternalStore(
    subscribe,
    () => read(name),
    () => "",
  );
  return query ? `${href}?${query}` : href;
}

/** On the list's page: keeps what the address says, each time it changes. */
export function RememberList({ name }: { name: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  useEffect(() => {
    write(name, query);
  }, [name, pathname, query]);
  return null;
}

/** A link back to a list, as it was left. */
export function RememberedLink({
  name,
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { name: string; href: string }) {
  return <Link href={useRememberedList(name, href)} {...props} />;
}

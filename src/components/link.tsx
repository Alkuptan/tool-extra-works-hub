import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * The tool's link: Next's, without fetching the page in advance.
 *
 * Next fetches every link that scrolls into view. On the cases list that is
 * about a hundred requests to the server for one person opening one screen,
 * and with several people at once it passed what the free hosting plan
 * serves in a minute: everybody got errors (plan 047, DECISIONS 0061). A
 * screen is now asked for when it is clicked; `loading.tsx` shows its
 * skeleton at once. Import this, never "next/link".
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}

"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import Link from "@/components/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/format";
import { STREAM_LABELS } from "../labels";
import { NEW_CASE_MOST, NEW_CASE_SHOWN, byWeek, unseenCount, type NewCase } from "../new-cases";

const SEEN_KEY = "new-cases-seen";

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * The same number on the tool's icon, where it is installed as an app (the
 * taskbar or dock on a computer, the home screen on a phone). A browser that
 * cannot do it is left alone. It moves only while the tool is open: nothing
 * runs in the background.
 */
function showOnIcon(count: number) {
  try {
    const nav = navigator as BadgeNavigator;
    if (count > 0) void nav.setAppBadge?.(count)?.catch(() => {});
    else void nav.clearAppBadge?.()?.catch(() => {});
  } catch {
    // no badge on this browser
  }
}

/** An iPhone shows the number on the icon only once notifications are allowed for the installed app. */
function askForIconNumber() {
  try {
    const installed =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (installed && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {});
    }
  } catch {
    // nothing to ask
  }
}

function readSeen(): number | null {
  try {
    const kept = Number(window.localStorage.getItem(SEEN_KEY));
    return Number.isFinite(kept) && kept > 0 ? kept : null;
  } catch {
    return null;
  }
}

/**
 * The bell in the header (plan 080): the cases added in the last two weeks, a
 * week at a time, in a small window under the button that leaves the screen
 * usable. The number is what was added since this person last opened it (kept
 * in this browser). The cases arrive after the page, like the menu's numbers,
 * and without a Suspense boundary (DECISIONS 0071).
 */
export function NewCasesBell({ cases, mine }: { cases: Promise<NewCase[]>; mine: boolean }) {
  const [list, setList] = useState<NewCase[]>([]);
  const [seen, setSeen] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let wanted = true;
    cases.then(
      (arrived) => {
        if (!wanted) return;
        setList(arrived);
        setSeen(readSeen());
        setNow(Date.now());
      },
      () => {},
    );
    return () => {
      wanted = false;
    };
  }, [cases]);

  const unseen = now === null ? 0 : unseenCount(list, seen, now);
  useEffect(() => {
    if (now !== null) showOnIcon(unseen);
  }, [unseen, now]);
  const weeks = byWeek(list, now ?? 0);
  const isNew = (one: NewCase) =>
    now !== null && Date.parse(one.addedAt) > (seen ?? now - 7 * 86_400_000);

  function change(next: boolean) {
    setOpen(next);
    // asked on the person's own press, and only in the installed app
    if (next) askForIconNumber();
    // the marks stay while the window is open; closing it is "I have seen these"
    if (!next) {
      const at = Date.now();
      setSeen(at);
      try {
        window.localStorage.setItem(SEEN_KEY, String(at));
      } catch {
        // a browser that keeps nothing: the number comes back next time
      }
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={change} modal={false}>
      <DropdownMenuTrigger
        className="relative rounded-full p-2 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={unseen > 0 ? `New cases: ${unseen} new` : "New cases"}
        data-new-cases-bell
      >
        <Bell aria-hidden className="size-5" />
        {unseen > 0 ? (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 font-semibold text-white"
            data-new-cases-count
          >
            {unseen > 99 ? "99+" : unseen}
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[70vh] w-88 max-w-[calc(100vw-2rem)]"
        data-new-cases
        // the screen behind stays usable: a click outside closes the window and still lands
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-foreground">New cases</span>
          <span>
            {mine ? "Your cases added" : "Cases added"} to the register in the last two weeks.
          </span>
        </DropdownMenuLabel>
        <Week title="Last 7 days" cases={weeks.thisWeek} isNew={isNew} />
        <Week title="The 7 days before" cases={weeks.lastWeek} isNew={isNew} />
        {list.length >= NEW_CASE_MOST ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
            Only the latest {NEW_CASE_MOST} are counted here.
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Week({
  title,
  cases,
  isNew,
}: {
  title: string;
  cases: NewCase[];
  isNew: (one: NewCase) => boolean;
}) {
  const shown = cases.slice(0, NEW_CASE_SHOWN);
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="flex items-center justify-between">
        <span>{title}</span>
        <span className="tabular-nums" data-new-cases-week>
          {cases.length === 1 ? "1 case" : `${cases.length} cases`}
        </span>
      </DropdownMenuLabel>
      {cases.length === 0 ? (
        <p className="px-2 py-1.5 text-sm text-muted-foreground">No new case.</p>
      ) : null}
      {shown.map((one) => (
        <DropdownMenuItem key={one.id} asChild>
          <Link href={`/cases/${one.id}`} className="flex items-start gap-2">
            <span
              aria-hidden
              className={`mt-1.5 size-2 shrink-0 rounded-full ${isNew(one) ? "bg-destructive" : "bg-transparent"}`}
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium">{one.unit ?? one.ref}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDate(one.addedAt)}
                </span>
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {[
                  one.ref,
                  one.client,
                  one.zone,
                  one.stream ? STREAM_LABELS[one.stream as keyof typeof STREAM_LABELS] : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </Link>
        </DropdownMenuItem>
      ))}
      {cases.length > shown.length ? (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          and {cases.length - shown.length} more.
        </p>
      ) : null}
    </>
  );
}

import { cache } from "react";
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { currentUser } from "@/lib/supabase/dal";
import { SHELL_CONFIG, type NavCounts } from "@/components/shell/nav-config";
import { log } from "@/lib/log";
import type { Role } from "@/lib/supabase/dal";
import { UserMenu } from "@/components/shell/user-menu";
import { countWaitingRequests } from "@/features/requests/queries";
import { canSeeFinance } from "@/features/finance/queries";
import { countDueEmails } from "@/features/client-emails/queries";
import { ListRefreshOnMove } from "@/features/cases/components/list-refresh";
import { WaitTurn } from "@/components/wait-turn";
import { MenuWithCounts } from "@/components/shell/menu-with-counts";
import { PageFrame } from "@/components/shell/page-frame";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { listNewCases } from "@/features/cases/queries";
import { NewCasesBell } from "@/features/cases/components/new-cases-bell";
import { ScreenAge } from "@/components/shell/screen-age";

/**
 * The numbers and switches the menu shows. Asked once per page view and not
 * waited for: the page and the menu appear first, the numbers arrive after.
 * A failed count never takes the page down — the menu just shows none.
 */
const navCounts = cache(async (role: Role): Promise<NavCounts> => {
  const admin = role === "admin";
  try {
    const [waitingRequests, dueEmails, finance] = await Promise.all([
      admin ? countWaitingRequests() : Promise.resolve(undefined),
      admin ? countDueEmails() : Promise.resolve(undefined),
      // Finance shows for admins, and for viewers only when an admin has switched it on.
      role !== "project_manager" ? canSeeFinance() : Promise.resolve(false),
    ]);
    // The newsletters due are not counted here: that read is too heavy to run
    // on every page (it slowed the whole tool down). The Emails screen lists them.
    return { ...(admin ? { waitingRequests, dueEmails } : {}), flags: { finance } };
  } catch (error) {
    log.error("nav.counts_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return firstCounts(role);
  }
});

/** What the menu shows until the counts arrive. */
function firstCounts(role: Role): NavCounts {
  return { flags: { finance: role === "admin" } };
}

/**
 * THE auth gate. Every route in the (app) group renders inside this layout,
 * so anonymous (and deactivated) users can never see a page here. This gate
 * only AUTHENTICATES — role checks (authorization) belong to each page and
 * its actions, with RLS as the backstop. Middleware only refreshes sessions;
 * it is not an auth layer.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const first = firstCounts(user.role);
  // not waited for: the menu takes the numbers when they arrive
  const counts = navCounts(user.role);
  // the bell's cases too: after the page, and none when the read fails
  const newCases = listNewCases();

  return (
    <div className="flex h-dvh flex-col">
      <ListRefreshOnMove />
      <WaitTurn />
      <header className="flex h-16 shrink-0 items-center justify-between border-b px-4 pt-[env(safe-area-inset-top)] max-md:h-[calc(3.5rem+env(safe-area-inset-top))] md:px-6">
        <Link href="/cases" className="font-heading text-base font-semibold">
          {SHELL_CONFIG.toolName}
        </Link>
        <div className="flex items-center gap-4">
          <ScreenAge />
          <NewCasesBell cases={newCases} mine={user.role === "project_manager"} />
          <UserMenu name={user.full_name} email={user.email} role={user.role} />
        </div>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden w-60 shrink-0 overflow-y-auto border-r md:block">
          {/* Role computed here, server-side; nav components only receive it. */}
          <MenuWithCounts role={user.role} first={first} counts={counts} />
        </aside>
        <main className="flex-1 overflow-y-auto overscroll-y-contain">
          {/* the bottom padding keeps content clear of the fixed mobile bottom bar and the home indicator */}
          <div className="mx-auto w-full max-w-6xl px-4 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-6 md:py-6 md:pb-6">
            <PageFrame skeleton={<PageSkeleton />}>{children}</PageFrame>
          </div>
        </main>
      </div>
      <MenuWithCounts role={user.role} first={first} counts={counts} mobile />
    </div>
  );
}

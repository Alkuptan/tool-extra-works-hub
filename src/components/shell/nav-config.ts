import {
  History,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Target,
  ClipboardList,
  HardHat,
  Share2,
  Handshake,
  Inbox,
  Mail,
  Newspaper,
  MailCheck,
  Landmark,
  Settings,
  Upload,
  Users,
  type LucideIcon,
  TriangleAlert,
  CircleHelp,
} from "lucide-react";
import type { Enums } from "@/lib/supabase/database.types";

export const SHELL_CONFIG = {
  toolName: "Extra Works Hub",
} as const;

type Role = Enums<"app_role">;

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Who sees the entry. Omitted = everyone. The pages re-check on the server. */
  roles?: Role[];
  /** Key into the counts the layout passes in; shown as a small number when above 0. */
  countKey?: "waitingRequests" | "dueEmails";
  /** Shown only when the layout says this person may see it (decided server-side). */
  flag?: "finance";
};

export type NavCounts = Partial<Record<NonNullable<NavItem["countKey"]>, number>> & {
  /** A slower part of a count, added to it when it arrives (the newsletters due). */
  more?: Partial<Record<NonNullable<NavItem["countKey"]>, Promise<number>>>;
  /** Flags, not counts: e.g. finance figures are visible to this person. */
  flags?: Partial<Record<NonNullable<NavItem["flag"]>, boolean>>;
};

// "member" is the read-only Viewer role (management team).
export const NAV_ITEMS: NavItem[] = [
  { href: "/my-cases", label: "My cases", icon: ClipboardList, roles: ["project_manager"] },
  { href: "/dashboard", label: "Dashboard", icon: BarChart3, roles: ["admin", "member"] },
  { href: "/cases", label: "All cases", icon: Briefcase, roles: ["admin", "member"] },
  // the same list and filters, over the PM's own cases (open and finished)
  { href: "/cases", label: "All my cases", icon: Briefcase, roles: ["project_manager"] },
  { href: "/attention", label: "Due actions", icon: TriangleAlert },
  {
    href: "/requests",
    label: "Requests",
    icon: Inbox,
    roles: ["admin"],
    countKey: "waitingRequests",
  },
  {
    href: "/emails",
    label: "Emails",
    icon: MailCheck,
    roles: ["admin", "member"],
    countKey: "dueEmails",
  },
  { href: "/newsletters", label: "Newsletters", icon: Newspaper },
  { href: "/targets", label: "Targets", icon: Target },
  { href: "/contractor-targets", label: "Contractor targets", icon: Handshake },
  { href: "/import", label: "Import", icon: Upload, roles: ["admin"] },
  {
    href: "/finance",
    label: "Finance",
    icon: Landmark,
    roles: ["admin", "member"],
    flag: "finance",
  },
  { href: "/project-managers", label: "Project managers", icon: HardHat, roles: ["admin"] },
  { href: "/units", label: "Units", icon: Building2, roles: ["admin", "member"] },
  { href: "/email-templates", label: "Email templates", icon: Mail, roles: ["admin"] },
  { href: "/holidays", label: "Holidays", icon: CalendarDays, roles: ["admin", "member"] },
  { href: "/data-feeds", label: "Data feeds", icon: Share2, roles: ["admin"] },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["admin"] },
  { href: "/activity", label: "Activity log", icon: History, roles: ["admin"] },
  { href: "/help", label: "Help", icon: CircleHelp },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function navItemsFor(role: Role, counts: NavCounts = {}): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      (!item.roles || item.roles.includes(role)) && (!item.flag || counts.flags?.[item.flag]),
  );
}

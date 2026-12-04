import { requireSessionPage } from "@/lib/supabase/dal";
import { canManageNewsletters } from "@/features/newsletter-units/permissions";
import { NewsletterTabs } from "@/features/newsletter-units/components/newsletter-tabs";

/** The newsletter module's own row of tabs, under the hub's menu. */
export default async function NewslettersLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSessionPage();
  const admin = canManageNewsletters(user);
  const tabs = [
    { href: "/newsletters/units", label: "Units" },
    { href: "/newsletters/mail", label: "Email" },
    { href: "/newsletters/templates", label: "Templates" },
    ...(admin
      ? [
          { href: "/newsletters/design", label: "Design" },
          { href: "/newsletters/storage", label: "Storage" },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <NewsletterTabs tabs={tabs} />
      {children}
    </div>
  );
}

/**
 * The Templates screen: the timeline templates a time schedule is filled from.
 *
 * Guard → query → authorize → render. Everyone signed in may look — a project
 * manager uses them on their own units — and only an admin may change them,
 * which the actions re-check and RLS backstops (migration 0036).
 */

import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { canManageNewsletters } from "@/features/newsletter-units/permissions";
import { listScheduleTemplates } from "@/features/newsletter-gantt/queries";
import { TemplateList } from "@/features/newsletter-gantt/components/template-list";

export const metadata = { title: "Timeline templates" };

export default async function TemplatesPage() {
  const user = await requireSessionPage();
  const templates = await listScheduleTemplates();
  const canEdit = canManageNewsletters(user);

  return (
    <>
      <PageHeader
        title="Timeline templates"
        description="One template per kind of work: mobilization, then the activities, each with its share of the days that are left. On a unit's page, Use a template fills the time schedule from one for the total duration you choose."
      />
      {!canEdit && <p className="text-muted-foreground mb-4 text-xs">Read-only for you.</p>}
      <TemplateList templates={templates} canEdit={canEdit} />
    </>
  );
}

import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { MonthPicker } from "@/features/targets/components/month-picker";
import { currentMonthInCairo, monthFromParam } from "@/features/targets/schema";
import { FiguresForm } from "@/features/monthly-figures/components/figures-form";
import { getMonthFigures } from "@/features/monthly-figures/queries";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function MonthlyFiguresPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin");
  const raw = await searchParams;
  const month = monthFromParam(
    Array.isArray(raw.month) ? raw.month[0] : raw.month,
    currentMonthInCairo(),
  );
  const figures = await getMonthFigures(month);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly figures"
        description="The month's revenue, targets, deferred revenue, gross profit and studied / paid counts. Sales come from the register."
      >
        <MonthPicker month={month} />
      </PageHeader>
      {/* key: a new month starts a fresh form */}
      <FiguresForm key={month} month={month} figures={figures} />
    </div>
  );
}

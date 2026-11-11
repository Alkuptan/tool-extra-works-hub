import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { HolidayList } from "@/features/holidays/components/holiday-list";
import { listHolidays } from "@/features/holidays/queries";

export default async function HolidaysPage() {
  const user = await requireRolePage("admin", "member");
  const holidays = await listHolidays();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Holidays"
        description="Days off besides Friday and Saturday. They are skipped when counting open agreement days."
      />
      <HolidayList holidays={holidays} canEdit={user.role === "admin"} />
    </div>
  );
}

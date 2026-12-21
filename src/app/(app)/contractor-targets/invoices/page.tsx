import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { currentMonthInCairo } from "@/features/targets/schema";
import { listSavedInvoices } from "@/features/contractor-invoices/queries";
import { InvoiceReview } from "@/features/contractor-invoices/components/invoice-review";

export const metadata = { title: "Contractor invoices" };

/** The month before this one: the invoices reviewed are last month's. */
function lastMonth(): string {
  const [year, month] = currentMonthInCairo().split("-").map(Number);
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, "0")}-01`;
}

export default async function ContractorInvoicesPage() {
  // the revenue is worked out on the dry cost: admin-only money
  await requireRolePage("admin");
  const saved = await listSavedInvoices();
  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Contractor invoices"
        description="Check the Red Sea contractors' monthly invoices against the PM progress, with the revenue each agreement earned."
      >
        <Button asChild size="sm" variant="outline">
          <Link href="/contractor-targets">Back to Contractor targets</Link>
        </Button>
      </PageHeader>
      <InvoiceReview defaultMonth={lastMonth()} saved={saved} />
    </div>
  );
}

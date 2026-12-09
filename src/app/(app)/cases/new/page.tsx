import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { CreateCaseForm } from "@/features/cases/components/create-case-form";

export default async function NewCasePage() {
  await requireRolePage("admin");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Add a case"
        description="For a paid invoice that is not in an iGouna report. If an import later brings the same invoice number, it fills in the imported figures."
      />
      <CreateCaseForm />
      <p className="text-sm">
        <Link href="/cases" className="underline underline-offset-4">
          Back to the list
        </Link>
      </p>
    </div>
  );
}

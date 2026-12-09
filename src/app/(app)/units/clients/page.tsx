import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ClientTemplate } from "@/features/units/components/client-template";
import { getUnitClientsSheet } from "@/features/units/queries";

export default async function UnitClientsPage() {
  await requireRolePage("admin");
  const rows = await getUnitClientsSheet();
  const own = rows.filter((r) => r.own).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Unit clients"
        description="Client name and emails per unit, for the whole tool: cases, client emails and newsletters."
      />
      <Card>
        <CardHeader>
          <CardTitle>Fill them in Excel</CardTitle>
          <CardDescription>
            The template lists every unit with a case, with the client the tool has now:{" "}
            {own.toLocaleString("en-GB")} set here, the rest as iGouna has them. Change what is
            wrong, add the emails, upload it back. What you set is kept: imports never replace it or
            ask about it. To hand a unit back to iGouna, clear it on the unit&apos;s own page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClientTemplate rows={rows} />
        </CardContent>
      </Card>
      <p className="text-sm">
        <Link href="/units" className="underline underline-offset-4">
          Back to Units
        </Link>
      </p>
    </div>
  );
}

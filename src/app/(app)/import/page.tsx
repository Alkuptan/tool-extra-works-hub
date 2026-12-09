import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ImportForm } from "@/features/imports/components/import-form";

export default async function ImportPage() {
  await requireRolePage("admin");
  return (
    <div className="space-y-6">
      <PageHeader title="Import" description="Bring the latest iGouna download into the register.">
        <Button asChild variant="outline">
          <Link href="/import/history">Import history</Link>
        </Button>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>Upload a report</CardTitle>
          <CardDescription>
            New invoices are added as Unassigned. Existing ones are updated only where iGouna&apos;s
            figures changed. A blank never wipes a value, a figure you changed by hand is never
            replaced, and uploading the same file twice changes nothing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ImportForm />
        </CardContent>
      </Card>
    </div>
  );
}

import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UnitDatesSheet } from "@/features/units/components/unit-dates-sheet";
import { getUnitDatesSheet } from "@/features/units/queries";

export default async function UnitDatesPage() {
  await requireRolePage("admin");
  const { units, missing } = await getUnitDatesSheet();
  const legacy = units.filter((u) => u.legacy).length;
  const withCases = units.filter((u) => u.cases > 0).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Unit dates"
        description="Contractual delivery, readiness and handover date per unit, in one sheet: these decide whether a case is After or Before Delivery."
      />
      <Card>
        <CardHeader>
          <CardTitle>Change them in Excel</CardTitle>
          <CardDescription>
            The sheet lists every unit the tool has ({units.length.toLocaleString("en-GB")};{" "}
            {withCases.toLocaleString("en-GB")} with cases, {legacy.toLocaleString("en-GB")} legacy)
            with its dates. Change or add dates, add rows for new units, upload it back: you see
            what would change before anything is saved. A date you set here is kept: the source
            files do not replace it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <UnitDatesSheet rows={units} missing={missing} />
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Legacy units.</span> A unit that has
              cases and is not in the sheet you upload becomes a legacy unit: already delivered,
              with no dates. Its cases are After Delivery and are planned from the payment date.
              Writing Yes in the Legacy unit column does the same; clearing it undoes it.
              {missing.length > 0
                ? ` ${missing.length.toLocaleString("en-GB")} unit codes on cases are not in the list at all, so the next upload marks them legacy unless you add them to the sheet.`
                : ""}
            </li>
            <li>
              <span className="font-medium text-foreground">After or Before Delivery.</span> A new
              case with nothing set takes it from these dates: paid from 6 months before the
              delivery date onwards (or after the handover, or on a legacy unit) is After Delivery;
              paid earlier is Before Delivery. Cases that already have it set are left as they are.
            </li>
            <li>An empty date cell clears the date. The Project and Cases columns are not read.</li>
          </ul>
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

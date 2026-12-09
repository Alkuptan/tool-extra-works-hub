import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate, formatDateTime, formatEgp, formatPercent } from "@/lib/format";
import { StatusBadge } from "@/features/cases/components/status-badge";
import { isAdmin } from "@/features/cases/permissions";
import { listChanges } from "@/features/cases/queries";
import { UnitClientForm } from "@/features/units/components/unit-client-form";
import { UnitFieldForm } from "@/features/units/components/unit-field-form";
import { getUnit, listUnitCases } from "@/features/units/queries";
import { UNIT_FIELDS, type UnitField } from "@/features/units/schema";

export default async function UnitPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRolePage("admin", "member");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const unit = await getUnit(id);
  if (!unit) notFound();
  const admin = isAdmin(user);
  const [cases, changes] = await Promise.all([
    listUnitCases(unit.unit_code),
    admin ? listChanges(id) : Promise.resolve([]),
  ]);

  const values: Partial<Record<UnitField, string | null>> = {};
  for (const key of Object.keys(UNIT_FIELDS) as UnitField[]) {
    const value = unit[key];
    values[key] = value === null || value === undefined ? null : String(value);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={unit.unit_code}
        description={
          (unit.project ?? "No project recorded") +
          (unit.is_legacy_unit
            ? " · Legacy unit: already delivered; its cases are After Delivery (Units → Unit dates sheet)."
            : "")
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dates and status</CardTitle>
            <CardDescription>
              {unit.manually_edited_fields.length > 0
                ? `Edited by hand: ${unit.manually_edited_fields.join(", ")}.`
                : "From All Sales, the handovers file and Ready Units (Units → Update from source files). Values typed by hand are kept."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {(Object.keys(UNIT_FIELDS) as UnitField[]).map((key) => (
                <div key={key} className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted-foreground">{UNIT_FIELDS[key].label}</dt>
                  <dd>
                    {UNIT_FIELDS[key].kind === "date"
                      ? formatDate(values[key])
                      : (values[key] ?? "—")}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        {admin ? (
          <Card>
            <CardHeader>
              <CardTitle>Change a value (admin)</CardTitle>
              <CardDescription>
                Every change needs a note and is kept in the history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UnitFieldForm unitId={unit.id} currentValues={values} />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Client</CardTitle>
          <CardDescription>
            {unit.client_name || unit.client_emails
              ? "Set here, and used on every case of this unit."
              : "Not set here: the unit's cases show the client as iGouna has it."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {admin ? (
            <UnitClientForm
              unitId={unit.id}
              clientName={unit.client_name}
              clientEmails={unit.client_emails}
            />
          ) : (
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Client name</dt>
                <dd>{unit.client_name ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Client emails</dt>
                <dd>{unit.client_emails ?? "—"}</dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cases on this unit</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Case</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>PM</TableHead>
                <TableHead className="text-right">Value before VAT</TableHead>
                <TableHead className="text-right">Progress</TableHead>
              </TableRow>
            </TableHeader>
            <SortBody>
              {cases.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No cases on this unit.
                  </TableCell>
                </TableRow>
              ) : (
                cases.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link href={`/cases/${c.id}`} className="font-medium hover:underline">
                        {c.case_ref}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-72 truncate">
                      {c.scope_of_work ?? c.service ?? "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={c.status} />
                    </TableCell>
                    <TableCell>{c.pm_names ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEgp(c.amount_before_vat_egp)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.category === "fees" ? "—" : formatPercent(c.poc_current)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </SortBody>
          </Table>
        </CardContent>
      </Card>

      {admin && changes.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Change history (admin)</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3 text-sm">
              {changes.map((change) => (
                <li key={change.id} className="border-b pb-3 last:border-0">
                  <div>
                    <span className="font-medium">{change.field}</span>:{" "}
                    {change.old_value ?? "empty"} → {change.new_value ?? "empty"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {change.changed_by_profile?.full_name ?? "—"} ·{" "}
                    {formatDateTime(change.changed_at)}
                  </div>
                  <div className="text-xs">{change.note}</div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

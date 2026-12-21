import { PhoneCards } from "@/components/phone-cards";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate } from "@/lib/format";
import { listUnits } from "@/features/units/queries";
import { UNIT_PAGE_SIZE, unitFiltersSchema } from "@/features/units/schema";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function UnitsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireRolePage("admin", "member");
  const raw = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const parsed = unitFiltersSchema.safeParse({ q: one(raw.q) || undefined, page: one(raw.page) });
  const filters = parsed.success ? parsed.data : {};
  const { rows, total } = await listUnits(filters);
  const page = filters.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / UNIT_PAGE_SIZE));
  const href = (target: number) =>
    `/units?${new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), page: String(target) }).toString()}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Units"
        description="Delivery, readiness and handover dates per unit, and the unit's client where set here."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} units</Badge>
        {user.role === "admin" ? (
          <>
            <Button asChild variant="outline">
              <Link href="/units/dates">Unit dates sheet</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/units/clients">Client names and emails</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/units/import">Update from source files</Link>
            </Button>
          </>
        ) : null}
      </PageHeader>
      {/* A plain GET form: the search lives in the URL and needs no client code. */}
      <form className="flex gap-2" action="/units">
        <Input
          name="q"
          defaultValue={filters.q ?? ""}
          placeholder="Search unit or project"
          className="max-w-sm"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <PhoneCards>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unit</TableHead>
              <TableHead>Project</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Client emails</TableHead>
              <TableHead>Delivery</TableHead>
              <TableHead>Readiness</TableHead>
              <TableHead>Handover notice</TableHead>
              <TableHead>Handover</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <SortBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                  No units found.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((unit) => (
                <TableRow key={unit.id}>
                  <TableCell>
                    <Link href={`/units/${unit.id}`} className="font-medium hover:underline">
                      {unit.unit_code}
                    </Link>
                    {unit.manually_edited_fields.length > 0 ? (
                      <div className="text-xs text-muted-foreground">edited by hand</div>
                    ) : null}
                  </TableCell>
                  <TableCell>{unit.project ?? "—"}</TableCell>
                  <TableCell className="max-w-56 truncate" title={unit.client_name ?? ""}>
                    {unit.client_name ?? "—"}
                  </TableCell>
                  <TableCell className="max-w-64 truncate" title={unit.client_emails ?? ""}>
                    {unit.client_emails ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(unit.delivery_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(unit.readiness_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(unit.handover_notice_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(unit.handover_date)}
                  </TableCell>
                  <TableCell>
                    {unit.is_legacy_unit ? (
                      <Badge variant="outline" title="An old unit, already delivered">
                        Legacy unit
                      </Badge>
                    ) : (
                      (unit.status ?? "—")
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </SortBody>
        </Table>
      </PhoneCards>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page {page} of {pages}
        </p>
        <div className="flex gap-2">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page - 1)}>Previous</Link>
            </Button>
          ) : null}
          {page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={href(page + 1)}>Next</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

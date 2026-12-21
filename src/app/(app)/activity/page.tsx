import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { STICKY_HEAD, ScrollTable } from "@/components/scroll-table";
import { NativeSelect } from "@/components/native-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDateTime } from "@/lib/format";
import { RevertButton } from "@/features/activity/components/revert-button";
import { FiguresCard } from "@/features/figures/components/figures-card";
import { getFiguresState } from "@/features/figures/queries";
import { figuresHealth } from "@/features/figures/schema";
import {
  AREA_LABELS,
  KIND_LABELS,
  fieldLabel,
  moveLabel,
  valueLabel,
} from "@/features/activity/labels";
import { listActivity, listPeople } from "@/features/activity/queries";
import {
  ACTIVITY_KINDS,
  ACTIVITY_PAGE_SIZE,
  activityFiltersSchema,
} from "@/features/activity/schema";

type SearchParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Everything the tool has recorded, newest first: who did what, when and why.
 * An admin can put one field change back from here. Admin only.
 */
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireRolePage("admin");
  const raw = await searchParams;
  const filters = activityFiltersSchema.parse({
    from: first(raw.from),
    to: first(raw.to),
    person: first(raw.person),
    kind: first(raw.kind),
    q: first(raw.q),
    page: first(raw.page),
  });
  const [{ entries, total }, people, figures] = await Promise.all([
    listActivity(filters),
    listPeople(),
    getFiguresState(),
  ]);
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));
  const filtered = Boolean(
    filters.from || filters.to || filters.person || filters.kind || filters.q,
  );

  const pageHref = (page: number) => {
    const params = new URLSearchParams();
    for (const key of ["from", "to", "person", "kind", "q"] as const) {
      const value = filters[key];
      if (value) params.set(key, value);
    }
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return query ? `/activity?${query}` : "/activity";
  };

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="Activity log"
        description="Everything recorded in the tool, newest first: who did what, when and why. One field change can be put back with Revert."
      >
        <Badge variant="secondary">{total.toLocaleString("en-GB")} entries</Badge>
      </PageHeader>

      <FiguresCard
        health={figuresHealth(figures, new Date())}
        fullAt={figures.fullAt ? formatDateTime(figures.fullAt) : null}
        waiting={figures.waiting}
        check={
          figures.lastCheck
            ? `${formatDateTime(figures.lastCheck.at)}: ${figures.lastCheck.lookedAt} cases looked at, ${figures.lastCheck.drift} differ`
            : null
        }
        redoAsked={figures.redoAsked}
      />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="flex w-56 flex-col gap-1">
          <Label htmlFor="q">Case, unit or field</Label>
          <Input id="q" name="q" defaultValue={filters.q ?? ""} placeholder="e.g. M4-12" />
        </div>
        <div className="flex w-48 flex-col gap-1">
          <Label htmlFor="kind">Kind</Label>
          <NativeSelect id="kind" name="kind" defaultValue={filters.kind ?? ""}>
            <option value="">Everything</option>
            {ACTIVITY_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex w-52 flex-col gap-1">
          <Label htmlFor="person">By</Label>
          <NativeSelect id="person" name="person" defaultValue={filters.person ?? ""}>
            <option value="">Anyone</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="from">From</Label>
          <Input id="from" name="from" type="date" defaultValue={filters.from ?? ""} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="to">To</Label>
          <Input id="to" name="to" type="date" defaultValue={filters.to ?? ""} />
        </div>
        <Button type="submit">Show</Button>
        {filtered ? (
          <Button asChild variant="ghost">
            <Link href="/activity">Clear</Link>
          </Button>
        ) : null}
      </form>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {filtered ? "Nothing recorded matches these filters." : "Nothing has been recorded yet."}
        </p>
      ) : (
        <ScrollTable cards>
          <TableHeader className={STICKY_HEAD}>
            <TableRow>
              <TableHead className="w-40">When</TableHead>
              <TableHead className="w-40">By</TableHead>
              <TableHead className="w-36">Kind</TableHead>
              <TableHead className="w-56">On</TableHead>
              <TableHead>What</TableHead>
              <TableHead className="w-28 text-right">Revert</TableHead>
            </TableRow>
          </TableHeader>
          <SortBody>
            {entries.map((entry, index) => {
              const subject = entry.subject ?? "—";
              const link = entry.caseId
                ? `/cases/${entry.caseId}`
                : entry.unitId
                  ? `/units/${entry.unitId}`
                  : null;
              const field = fieldLabel(entry.field);
              const plain = entry.kind === "change" || entry.kind === "setting";
              const move = plain
                ? moveLabel(entry.field, entry.oldValue, entry.newValue)
                : entry.oldValue !== null
                  ? moveLabel(entry.field, entry.oldValue, entry.newValue)
                  : entry.newValue !== null
                    ? valueLabel(entry.field, entry.newValue)
                    : "";
              return (
                <TableRow key={`${entry.changeId ?? entry.area}-${entry.at}-${index}`}>
                  <TableCell className="align-top whitespace-nowrap text-muted-foreground">
                    {formatDateTime(entry.at)}
                  </TableCell>
                  <TableCell className="align-top">{entry.who ?? "—"}</TableCell>
                  <TableCell className="align-top">
                    {KIND_LABELS[entry.kind] ?? entry.kind}
                    {entry.isRevert ? (
                      <Badge variant="outline" className="ml-1">
                        revert
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="text-xs text-muted-foreground">
                      {AREA_LABELS[entry.area] ?? entry.area}
                    </div>
                    {link ? (
                      <Link href={link} className="font-medium underline-offset-4 hover:underline">
                        {subject}
                      </Link>
                    ) : (
                      <span className="font-medium">{subject}</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top whitespace-normal">
                    <div className="break-words">
                      <span className="font-medium">{field}</span>
                      {move ? `${field ? ": " : ""}${move}` : null}
                    </div>
                    {entry.note ? (
                      <div className="text-xs break-words text-muted-foreground">{entry.note}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    {entry.reverted ? (
                      <span className="text-xs text-muted-foreground">Reverted</span>
                    ) : entry.revertable && entry.changeId ? (
                      <RevertButton
                        changeId={entry.changeId}
                        what={`${field} of ${subject}`}
                        from={valueLabel(entry.field, entry.newValue)}
                        to={valueLabel(entry.field, entry.oldValue)}
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              );
            })}
          </SortBody>
        </ScrollTable>
      )}

      {pages > 1 ? (
        <div className="flex items-center gap-3 text-sm">
          {filters.page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(filters.page - 1)}>Newer</Link>
            </Button>
          ) : null}
          <span className="text-muted-foreground">
            Page {filters.page} of {pages.toLocaleString("en-GB")}
          </span>
          {filters.page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(filters.page + 1)}>Older</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

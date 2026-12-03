import Link from "next/link";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/**
 * "Show the targets of one PM and / or one contractor." A plain form: the
 * choice goes in the address bar, so a filtered view can be bookmarked or sent.
 */
export function TargetFilters({
  path,
  month,
  pm,
  contractor,
  pms,
  contractors,
  hidePm = false,
}: {
  /** "/targets" or "/contractor-targets". */
  path: string;
  month: string;
  pm: string;
  contractor: string;
  pms: string[];
  contractors: string[];
  /** A PM's own list has nobody else to choose. */
  hidePm?: boolean;
}) {
  return (
    <form method="get" action={path} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="month" value={month.slice(0, 7)} />
      {hidePm ? null : (
        <div className="flex w-56 flex-col gap-1">
          <Label htmlFor="filter-pm">PM</Label>
          <NativeSelect id="filter-pm" name="pm" defaultValue={pm}>
            <option value="">Every PM</option>
            {pms.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="flex w-64 flex-col gap-1">
        <Label htmlFor="filter-contractor">Contractor</Label>
        <NativeSelect id="filter-contractor" name="contractor" defaultValue={contractor}>
          <option value="">Every contractor</option>
          {contractors.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Button type="submit" variant="outline">
        Show
      </Button>
      {pm || contractor ? (
        <Button asChild variant="ghost">
          <Link href={`${path}?month=${month.slice(0, 7)}`}>Clear</Link>
        </Button>
      ) : null}
    </form>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import { PickFilter } from "@/components/pick-filter";
import { Button } from "@/components/ui/button";
import { PICK_NONE } from "@/lib/picks";

/**
 * The targets of some PMs and / or some contractors: tick lists, as on the
 * cases list (plan 090), several at once or all but some. The choice goes in
 * the address, so a filtered view can be bookmarked or sent.
 */
export function TargetFilters({
  path,
  month,
  pms,
  contractors,
  hidePm = false,
  stream,
  noPm = false,
  noContractor = false,
}: {
  /** "/targets" or "/contractor-targets". */
  path: string;
  month: string;
  pms: string[];
  contractors: string[];
  /** A PM's own list has nobody else to choose. */
  hidePm?: boolean;
  /** Given on the PM targets page: "", "after_delivery" or "before_delivery". */
  stream?: string;
  /** Some lines have no PM / no contractor: they are a choice of their own. */
  noPm?: boolean;
  noContractor?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filtered = Boolean(stream) || searchParams.has("pm") || searchParams.has("contractor");

  function setStream(value: string) {
    const params = new URLSearchParams(searchParams);
    if (value) params.set("stream", value);
    else params.delete("stream");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      {stream === undefined ? null : (
        <div className="w-48">
          <NativeSelect
            id="filter-stream"
            aria-label="Delivery"
            value={stream}
            onChange={(event) => setStream(event.target.value)}
          >
            <option value="">After and before</option>
            <option value="after_delivery">After Delivery</option>
            <option value="before_delivery">Before Delivery</option>
          </NativeSelect>
        </div>
      )}
      {hidePm ? null : (
        <div className="w-56">
          <PickFilter
            name="pm"
            label="PM"
            options={[
              ...(noPm ? [{ value: PICK_NONE, label: "(No PM)" }] : []),
              ...pms.map((name) => ({ value: name, label: name })),
            ]}
          />
        </div>
      )}
      <div className="w-64">
        <PickFilter
          name="contractor"
          label="Contractor"
          options={[
            ...(noContractor ? [{ value: PICK_NONE, label: "(No contractor)" }] : []),
            ...contractors.map((name) => ({ value: name, label: name })),
          ]}
        />
      </div>
      {filtered ? (
        <Button asChild variant="ghost">
          <Link href={`${path}?month=${month.slice(0, 7)}`}>Clear</Link>
        </Button>
      ) : null}
    </div>
  );
}

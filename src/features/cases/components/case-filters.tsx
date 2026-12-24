"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { OPEN_STATUSES, SCHEDULE_INDEX_LABELS, STATUS_LABELS } from "../labels";
import { PICK_NONE } from "@/lib/picks";
import { LIST_STATUSES } from "../schema";
import { PickFilter } from "@/components/pick-filter";

// Stream, status and schedule are also buttons on the page itself (one click,
// one value); the tick lists here take several values, or all but some (plan
// 088). Finance system, category and record class are not offered (the list is works cases,
// historic left out).

/**
 * Filters live in the URL, so a filtered list can be bookmarked or sent on.
 * `pms` is the PMs who hold open cases; a PM picked earlier who no longer does
 * stays in the list so the choice can be seen and cleared.
 */
export function CaseFilters({
  pms,
  contractors,
  zones = [],
  opensOnOpen = false,
}: {
  pms: { id: string; name: string }[];
  contractors: string[];
  /** The projects (zones) of the cases the person may read. */
  zones?: string[];
  /** A project manager's list: no status in the address means the open cases. */
  opensOnOpen?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [text, setText] = useState(searchParams.get("q") ?? "");

  function set(key: string, value: string) {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    params.delete("show");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          set("q", text.trim());
        }}
      >
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search case, invoice, quotation, unit or client"
          className="max-w-md"
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-4 xl:grid-cols-8">
        <PickFilter
          name="status"
          label="Status"
          options={LIST_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
          short={{ open: OPEN_STATUSES }}
          whenAll={opensOnOpen ? "all" : ""}
          whenNone={opensOnOpen ? "open" : undefined}
        />
        <PickFilter
          name="sched"
          label="Schedule"
          options={Object.entries(SCHEDULE_INDEX_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          short={{ late: ["behind", "delayed"] }}
        />
        {zones.length > 0 ? (
          <PickFilter
            name="zone"
            label="Project"
            loose
            options={[
              { value: PICK_NONE, label: "(No project)" },
              ...zones.map((name) => ({ value: name, label: name })),
            ]}
          />
        ) : null}
        <PickFilter
          name="contractor"
          label="Contractor"
          options={[
            { value: PICK_NONE, label: "(No contractor)" },
            ...contractors.map((name) => ({ value: name, label: name })),
          ]}
        />
        <PickFilter
          name="pm"
          label="PM"
          options={[
            { value: PICK_NONE, label: "No PM (open cases)" },
            ...pms.map((pm) => ({ value: pm.id, label: pm.name })),
          ]}
        />
        <NativeSelect
          aria-label="Legacy cases"
          value={searchParams.get("legacy") ?? ""}
          onChange={(event) => set("legacy", event.target.value)}
        >
          <option value="">Legacy shown</option>
          <option value="hide">Without legacy</option>
          <option value="only">Only legacy</option>
        </NativeSelect>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Invoiced from
          <Input
            type="date"
            value={searchParams.get("from") ?? ""}
            onChange={(event) => set("from", event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Invoiced to
          <Input
            type="date"
            value={searchParams.get("to") ?? ""}
            onChange={(event) => set("to", event.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

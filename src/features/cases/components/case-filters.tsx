"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { SCHEDULE_INDEX_LABELS } from "../labels";

// Stream, status and schedule are buttons on the page itself; finance system,
// category and record class are not offered (the list is works cases,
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
  withSchedule = false,
}: {
  pms: { id: string; name: string }[];
  contractors: string[];
  /** The projects (zones) of the cases the person may read. */
  zones?: string[];
  /** The schedule as a list here, where the page has no schedule buttons. */
  withSchedule?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [text, setText] = useState(searchParams.get("q") ?? "");
  const zone = searchParams.get("zone") ?? "";

  function set(key: string, value: string) {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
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
      <div className="grid grid-cols-2 items-end gap-2 md:grid-cols-6">
        {withSchedule ? (
          <NativeSelect
            aria-label="Every schedule"
            value={searchParams.get("sched") ?? ""}
            onChange={(event) => set("sched", event.target.value)}
          >
            <option value="">Every schedule</option>
            <option value="late">Behind or delayed</option>
            {Object.entries(SCHEDULE_INDEX_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        {zones.length > 0 ? (
          <NativeSelect
            aria-label="Project"
            value={zones.find((z) => z.toLowerCase() === zone.toLowerCase()) ?? zone}
            onChange={(event) => set("zone", event.target.value)}
          >
            <option value="">Every project</option>
            <option value="none">No project</option>
            {zones.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        <NativeSelect
          aria-label="Contractor"
          value={searchParams.get("contractor") ?? ""}
          onChange={(event) => set("contractor", event.target.value)}
        >
          <option value="">Every contractor</option>
          {contractors.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Project manager"
          value={searchParams.get("pm") ?? ""}
          onChange={(event) => set("pm", event.target.value)}
        >
          <option value="">Every PM</option>
          <option value="none">No PM (open cases)</option>
          {pms.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
        </NativeSelect>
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

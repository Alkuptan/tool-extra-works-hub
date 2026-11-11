"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import {
  CATEGORY_LABELS,
  FINANCE_SYSTEM_LABELS,
  RECORD_CLASS_LABELS,
  SCHEDULE_INDEX_LABELS,
  STATUS_LABELS,
  STREAM_LABELS,
} from "../labels";

const FILTERS: { key: string; all: string; options: Record<string, string> }[] = [
  { key: "system", all: "Both finance systems", options: FINANCE_SYSTEM_LABELS },
  { key: "stream", all: "Both streams", options: STREAM_LABELS },
  { key: "category", all: "Works and fees", options: CATEGORY_LABELS },
  { key: "klass", all: "Every record class", options: RECORD_CLASS_LABELS },
  { key: "status", all: "Every status", options: STATUS_LABELS },
  { key: "sched", all: "Every schedule", options: SCHEDULE_INDEX_LABELS },
];

/** Filters live in the URL, so a filtered list can be bookmarked or sent on. */
export function CaseFilters({ pms }: { pms: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [text, setText] = useState(searchParams.get("q") ?? "");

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
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {FILTERS.map((filter) => (
          <NativeSelect
            key={filter.key}
            aria-label={filter.all}
            // "all" is a real choice for record class: without it the list
            // falls back to its default (Active).
            value={searchParams.get(filter.key) ?? ""}
            onChange={(event) => set(filter.key, event.target.value)}
          >
            <option value={filter.key === "klass" ? "all" : ""}>{filter.all}</option>
            {filter.key === "klass" ? <option value="">Active (default)</option> : null}
            {Object.entries(filter.options)
              .filter(([key]) => !(filter.key === "klass" && key === "active"))
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </NativeSelect>
        ))}
        <NativeSelect
          aria-label="Project manager"
          value={searchParams.get("pm") ?? ""}
          onChange={(event) => set("pm", event.target.value)}
        >
          <option value="">Every PM</option>
          {pms.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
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

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NativeSelect } from "@/components/native-select";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Option = { value: string; label: string };

/** Filters live in the URL, so a filtered view can be bookmarked or sent on. */
export function DashboardFilters({
  years,
  zones,
  products,
  contractors,
  pms,
}: {
  years: number[];
  zones: string[];
  products: string[];
  contractors: string[];
  pms: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`);
  }

  const list = (values: string[]): Option[] =>
    [...values].sort().map((v) => ({ value: v, label: v }));

  const filters: { key: string; all: string; options: Option[] }[] = [
    {
      key: "year",
      all: "Every year",
      options: years.map((y) => ({ value: String(y), label: String(y) })),
    },
    {
      key: "month",
      all: "Every month",
      options: MONTHS.map((m, i) => ({ value: String(i + 1), label: m })),
    },
    { key: "zone", all: "Every zone", options: list(zones) },
    { key: "product", all: "Every product", options: list(products) },
    { key: "contractor", all: "Every contractor", options: list(contractors) },
    { key: "pm", all: "Every PM", options: pms.map((p) => ({ value: p.id, label: p.name })) },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      {filters.map((f) => (
        <NativeSelect
          key={f.key}
          aria-label={f.all}
          value={params.get(f.key) ?? ""}
          onChange={(event) => set(f.key, event.target.value)}
        >
          <option value="">{f.all}</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
      ))}
    </div>
  );
}

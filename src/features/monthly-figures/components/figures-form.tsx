"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveMonthlyFigures } from "../actions";
import type { MonthFigures, StreamFigures } from "../queries";

type StreamForm = Record<keyof StreamFigures, string>;
const text = (v: number | null) => (v === null || v === undefined ? "" : String(v));
const streamForm = (f: StreamFigures): StreamForm => ({
  revenue: text(f.revenue),
  revenueTarget: text(f.revenueTarget),
  salesTarget: text(f.salesTarget),
  deferred: text(f.deferred),
});

const STREAM_FIELDS: { key: keyof StreamFigures; label: string }[] = [
  { key: "revenue", label: "Revenue" },
  { key: "revenueTarget", label: "Revenue target" },
  { key: "salesTarget", label: "Sales target" },
  { key: "deferred", label: "Deferred revenue (incl. VAT)" },
];

function Money({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        min={0}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** One month's figures. Blank boxes stay "not entered"; sales themselves come from the register. */
export function FiguresForm({ month, figures }: { month: string; figures: MonthFigures }) {
  const [ad, setAd] = useState(streamForm(figures.afterDelivery));
  const [bd, setBd] = useState(streamForm(figures.beforeDelivery));
  const [gpRevenue, setGpRevenue] = useState(text(figures.gpRevenue));
  const [cogs, setCogs] = useState(text(figures.cogs));
  const [products, setProducts] = useState(
    figures.products.map((p) => ({
      product: p.product,
      studied: text(p.studied),
      paid: text(p.paid),
    })),
  );
  const [newProduct, setNewProduct] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveMonthlyFigures({
        month,
        afterDelivery: ad,
        beforeDelivery: bd,
        gpRevenue,
        cogs,
        products,
      });
      if (!result.ok) toast.error(result.error);
      else toast.success("Saved.");
    });
  }

  const streams = [
    { title: "After Delivery", form: ad, set: setAd, prefix: "ad" },
    { title: "Before Delivery", form: bd, set: setBd, prefix: "bd" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-6 md:grid-cols-2">
        {streams.map((s) => (
          <fieldset key={s.prefix} className="flex flex-col gap-3 rounded-lg border p-4">
            <legend className="px-1 text-sm font-medium">{s.title} (EGP before VAT)</legend>
            {STREAM_FIELDS.map((f) => (
              <Money
                key={f.key}
                id={`${s.prefix}-${f.key}`}
                label={f.label}
                value={s.form[f.key]}
                onChange={(v) => s.set({ ...s.form, [f.key]: v })}
              />
            ))}
          </fieldset>
        ))}
      </div>

      <fieldset className="grid gap-3 rounded-lg border p-4 md:grid-cols-2">
        <legend className="px-1 text-sm font-medium">Gross profit (both streams)</legend>
        <Money id="gp-revenue" label="Revenue" value={gpRevenue} onChange={setGpRevenue} />
        <Money
          id="gp-cogs"
          label="COGS (cost, as a positive number)"
          value={cogs}
          onChange={setCogs}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
        <legend className="px-1 text-sm font-medium">
          Quotations studied and paid, per product
        </legend>
        {products.map((p, i) => (
          <div key={p.product} className="grid grid-cols-[minmax(0,12rem)_1fr_1fr] items-end gap-2">
            <span className="truncate pb-2 text-sm">{p.product}</span>
            <Money
              id={`studied-${i}`}
              label="Studied"
              value={p.studied}
              onChange={(v) =>
                setProducts(products.map((x, j) => (j === i ? { ...x, studied: v } : x)))
              }
            />
            <Money
              id={`paid-${i}`}
              label="Paid"
              value={p.paid}
              onChange={(v) =>
                setProducts(products.map((x, j) => (j === i ? { ...x, paid: v } : x)))
              }
            />
          </div>
        ))}
        <div className="flex gap-2">
          <Input
            aria-label="New product"
            placeholder="Add a product"
            value={newProduct}
            onChange={(e) => setNewProduct(e.target.value)}
            className="max-w-xs"
          />
          <Button
            variant="outline"
            disabled={!newProduct.trim() || products.some((p) => p.product === newProduct.trim())}
            onClick={() => {
              setProducts([...products, { product: newProduct.trim(), studied: "", paid: "" }]);
              setNewProduct("");
            }}
          >
            Add
          </Button>
        </div>
      </fieldset>

      <div>
        <Button onClick={save} disabled={isPending}>
          {isPending ? "Saving…" : "Save the month"}
        </Button>
      </div>
    </div>
  );
}

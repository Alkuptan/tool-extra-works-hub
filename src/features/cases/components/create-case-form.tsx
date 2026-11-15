"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { createCase } from "../actions";
import { FEE_TYPE_LABELS, FINANCE_SYSTEM_LABELS, STREAM_LABELS } from "../labels";

const BLANK = {
  financeSystem: "GS",
  invoiceId: "",
  quotationId: "",
  unitCode: "",
  category: "works",
  feeType: "other",
  stream: "",
  scopeOfWork: "",
  zone: "",
  clientName: "",
  clientEmail: "",
  invoiceDate: "",
  invoicePaidOn: "",
  amountBeforeVat: "",
  totalInclVat: "",
  contractualDurationDays: "",
  durationDays: "",
  notes: "",
  note: "",
};

function Row({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Admin only: a case that did not come from an iGouna report. */
export function CreateCaseForm() {
  const router = useRouter();
  const [form, setForm] = useState(BLANK);
  const [isPending, startTransition] = useTransition();
  const set = (key: keyof typeof BLANK) => (event: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));
  const fees = form.category === "fees";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createCase(form);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Case added.");
      router.push(`/cases/${result.data.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-4xl flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Row id="nc-system" label="Finance system">
          <NativeSelect id="nc-system" value={form.financeSystem} onChange={set("financeSystem")}>
            {Object.entries(FINANCE_SYSTEM_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Row>
        <Row
          id="nc-invoice"
          label="Invoice number"
          hint="Leave empty if there is none yet: the case gets a placeholder number."
        >
          <Input
            id="nc-invoice"
            type="number"
            min={1}
            value={form.invoiceId}
            onChange={set("invoiceId")}
          />
        </Row>
        <Row id="nc-quotation" label="Quotation number">
          <Input
            id="nc-quotation"
            type="number"
            min={1}
            value={form.quotationId}
            onChange={set("quotationId")}
          />
        </Row>
        <Row id="nc-unit" label="Unit">
          <Input id="nc-unit" value={form.unitCode} onChange={set("unitCode")} required />
        </Row>
        <Row id="nc-category" label="Works or fees">
          <NativeSelect id="nc-category" value={form.category} onChange={set("category")}>
            <option value="works">Works</option>
            <option value="fees">Fees</option>
          </NativeSelect>
        </Row>
        {fees ? (
          <Row id="nc-fee" label="Fee type">
            <NativeSelect id="nc-fee" value={form.feeType} onChange={set("feeType")}>
              {Object.entries(FEE_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Row>
        ) : (
          <Row id="nc-stream" label="To be constructed">
            <NativeSelect id="nc-stream" value={form.stream} onChange={set("stream")} required>
              <option value="">Choose…</option>
              {Object.entries(STREAM_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Row>
        )}
        <Row id="nc-scope" label="Scope of work">
          <Input id="nc-scope" value={form.scopeOfWork} onChange={set("scopeOfWork")} />
        </Row>
        <Row id="nc-zone" label="Zone">
          <Input id="nc-zone" value={form.zone} onChange={set("zone")} />
        </Row>
        <Row id="nc-client" label="Client name">
          <Input id="nc-client" value={form.clientName} onChange={set("clientName")} />
        </Row>
        <Row id="nc-email" label="Client email">
          <Input
            id="nc-email"
            type="email"
            value={form.clientEmail}
            onChange={set("clientEmail")}
          />
        </Row>
        <Row id="nc-date" label="Invoice date">
          <Input id="nc-date" type="date" value={form.invoiceDate} onChange={set("invoiceDate")} />
        </Row>
        <Row id="nc-paid" label="Invoice paid on">
          <Input
            id="nc-paid"
            type="date"
            value={form.invoicePaidOn}
            onChange={set("invoicePaidOn")}
          />
        </Row>
        <Row id="nc-amount" label="Invoice amount before VAT (EGP)">
          <Input
            id="nc-amount"
            type="number"
            min={0}
            step="any"
            value={form.amountBeforeVat}
            onChange={set("amountBeforeVat")}
            required
          />
        </Row>
        <Row id="nc-total" label="Total incl. VAT (EGP)" hint="Empty = same as before VAT.">
          <Input
            id="nc-total"
            type="number"
            min={0}
            step="any"
            value={form.totalInclVat}
            onChange={set("totalInclVat")}
          />
        </Row>
        {fees ? null : (
          <>
            <Row
              id="nc-cd"
              label="Contractual duration (days)"
              hint="The period agreed with the client."
            >
              <Input
                id="nc-cd"
                type="number"
                min={1}
                value={form.contractualDurationDays}
                onChange={set("contractualDurationDays")}
              />
            </Row>
            <Row id="nc-d" label="Planned duration (days)" hint="The PM's own plan.">
              <Input
                id="nc-d"
                type="number"
                min={1}
                value={form.durationDays}
                onChange={set("durationDays")}
              />
            </Row>
          </>
        )}
      </div>
      <Row id="nc-notes" label="Notes on the case">
        <Textarea id="nc-notes" rows={2} value={form.notes} onChange={set("notes")} />
      </Row>
      <Row
        id="nc-note"
        label="Why is it added by hand? (required)"
        hint="Kept in the case history."
      >
        <Textarea id="nc-note" rows={2} value={form.note} onChange={set("note")} required />
      </Row>
      <div>
        <Button type="submit" disabled={isPending || form.note.trim().length < 3}>
          {isPending ? "Adding…" : "Add case"}
        </Button>
      </div>
    </form>
  );
}

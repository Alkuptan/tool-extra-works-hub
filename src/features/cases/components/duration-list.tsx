"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { setDurationsByQuotation, type DurationListRow } from "../actions";
import { STATUS_LABELS } from "../labels";
import { DURATION_MOST_DAYS, readDurationList } from "../schema";

type Checked = { rows: DurationListRow[]; notFound: number[] };

/**
 * Contractual durations for many quotations at once (admin): paste the
 * quotation numbers (with their days, or one number of days for all), check
 * what would change, then apply under one note.
 */
export function DurationList() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [allDays, setAllDays] = useState("");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [isPending, startTransition] = useTransition();

  const days = /^\d+$/.test(allDays.trim()) ? Number(allDays.trim()) : null;
  const read = readDurationList(text, days);
  const toChange = checked?.rows.filter((row) => row.was !== row.days) ?? [];
  // what was checked is what is applied: typing again asks for a new check
  const edit = <T,>(set: (value: T) => void) => {
    return (value: T) => {
      set(value);
      setChecked(null);
    };
  };

  function run(apply: boolean) {
    startTransition(async () => {
      const result = await setDurationsByQuotation({ lines: read.lines, note, apply });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (!apply) {
        setChecked({ rows: result.data.rows, notFound: result.data.notFound });
        return;
      }
      const n = result.data.changed;
      toast.success(`Contractual days set on ${n} case${n === 1 ? "" : "s"}.`);
      setOpen(false);
      setText("");
      setAllDays("");
      setNote("");
      setChecked(null);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Durations for a list
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Contractual durations for a list of quotations</DialogTitle>
          <DialogDescription>
            Paste the quotation numbers, one a line. Put the days after each number (two columns
            copied from Excel work), or type one number of days for all of them. Nothing changes
            until you press Apply.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="duration-list">Quotations</Label>
            <Textarea
              id="duration-list"
              rows={7}
              className="font-mono text-sm"
              placeholder={"125034\t90\n125078\t120\n125101"}
              value={text}
              onChange={(event) => edit(setText)(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5 sm:max-w-64">
            <Label htmlFor="duration-all">Days for the lines with no days of their own</Label>
            <Input
              id="duration-all"
              type="number"
              min={1}
              max={DURATION_MOST_DAYS}
              inputMode="numeric"
              value={allDays}
              onChange={(event) => edit(setAllDays)(event.target.value)}
            />
          </div>
          {read.problems.length > 0 ? (
            <ul className="list-disc pl-5 text-sm text-destructive">
              {read.problems.slice(0, 8).map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
              {read.problems.length > 8 ? <li>and {read.problems.length - 8} more</li> : null}
            </ul>
          ) : null}
          {checked ? (
            <div className="grid gap-2 text-sm">
              <p>
                {toChange.length} case{toChange.length === 1 ? "" : "s"} will change
                {checked.rows.length - toChange.length > 0
                  ? `, ${checked.rows.length - toChange.length} already have these days`
                  : ""}
                .
              </p>
              {checked.notFound.length > 0 ? (
                <p className="text-destructive">
                  Not in the register: {checked.notFound.slice(0, 30).join(", ")}
                  {checked.notFound.length > 30 ? ` and ${checked.notFound.length - 30} more` : ""}
                </p>
              ) : null}
              {checked.rows.length > 0 ? (
                <div className="max-h-56 overflow-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-background text-left">
                      <tr className="border-b">
                        <th className="p-2 font-medium">Quotation</th>
                        <th className="p-2 font-medium">Unit</th>
                        <th className="p-2 font-medium">Case</th>
                        <th className="p-2 font-medium">Status</th>
                        <th className="p-2 text-right font-medium">Days now</th>
                        <th className="p-2 text-right font-medium">New days</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {checked.rows.map((row) => (
                        <tr key={row.caseId} className={row.was === row.days ? "opacity-50" : ""}>
                          <td className="p-2 tabular-nums">{row.quotationId}</td>
                          <td className="p-2">{row.unit ?? "—"}</td>
                          <td className="p-2">{row.caseRef ?? "—"}</td>
                          <td className="p-2">
                            {STATUS_LABELS[row.status as keyof typeof STATUS_LABELS] ?? row.status}
                          </td>
                          <td className="p-2 text-right tabular-nums">{row.was ?? "—"}</td>
                          <td className="p-2 text-right font-medium tabular-nums">{row.days}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <div className="grid gap-1.5">
                <Label htmlFor="duration-note">Note (kept in each case&apos;s history)</Label>
                <Input
                  id="duration-note"
                  value={note}
                  placeholder="Durations from the contracts, December"
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Close
          </Button>
          {checked && toChange.length > 0 ? (
            <Button
              type="button"
              disabled={isPending || note.trim().length < 3}
              onClick={() => run(true)}
            >
              {isPending
                ? "Saving…"
                : `Apply to ${toChange.length} case${toChange.length === 1 ? "" : "s"}`}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={isPending || read.lines.length === 0 || read.problems.length > 0}
              onClick={() => run(false)}
            >
              {isPending ? "Checking…" : "Check"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

/**
 * The timeline templates, one card each, with the editor for an admin.
 *
 * A template is short — a name, the products it suits, the total durations it
 * offers, the days of mobilization and a handful of activities with a share
 * each — so the whole of it is edited in place rather than on a page of its own.
 * Changing a template never touches a schedule already built from it.
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildFromTemplate, type ScheduleTemplate } from "@/lib/newsletter/schedule-template";
import { diffCalendarDays, fromIsoDate } from "@/lib/newsletter/dates";
import { deleteScheduleTemplate, saveScheduleTemplate } from "../actions";
import { saveScheduleTemplateSchema } from "../schema";

interface Draft {
  id?: string;
  name: string;
  products: string;
  durations: string;
  mobilizationDays: string;
  handoverDaysShort: string;
  handoverDaysLong: string;
  handoverLongFrom: string;
  activities: { name: string; share: string }[];
}

function toDraft(template: ScheduleTemplate): Draft {
  return {
    id: template.id,
    name: template.name,
    products: template.products.join(", "),
    durations: template.durations.join(", "),
    mobilizationDays: String(template.mobilizationDays),
    handoverDaysShort: String(template.handoverDaysShort),
    handoverDaysLong: String(template.handoverDaysLong),
    handoverLongFrom: String(template.handoverLongFrom),
    activities: template.activities.map((a) => ({ name: a.name, share: String(a.share) })),
  };
}

const EMPTY: Draft = {
  name: "",
  products: "",
  durations: "60, 90, 120",
  mobilizationDays: "30",
  handoverDaysShort: "7",
  handoverDaysLong: "14",
  handoverLongFrom: "150",
  activities: [{ name: "", share: "" }],
};

/** "a, b; c" → ["a", "b", "c"] */
function splitList(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function toPayload(draft: Draft) {
  return {
    id: draft.id,
    name: draft.name,
    products: splitList(draft.products),
    durations: splitList(draft.durations).map((part) => Number(part)),
    mobilizationDays: Number(draft.mobilizationDays),
    handoverDaysShort: Number(draft.handoverDaysShort),
    handoverDaysLong: Number(draft.handoverDaysLong),
    handoverLongFrom: Number(draft.handoverLongFrom),
    activities: draft.activities
      .filter((a) => a.name.trim() || a.share.trim())
      .map((a) => ({ name: a.name, share: Number(a.share) })),
  };
}

/** How many days each bar gets for one total duration: what the admin is really setting. */
function daysFor(template: ScheduleTemplate, total: number): { name: string; days: number }[] {
  const bars = buildFromTemplate(template, "2026-01-01", total) ?? [];
  return bars.map((bar) => ({
    name: bar.name,
    days: diffCalendarDays(fromIsoDate(bar.startDate)!, fromIsoDate(bar.finishDate)!) + 1,
  }));
}

function TemplateSummary({ template }: { template: ScheduleTemplate }) {
  const total = template.durations[Math.floor((template.durations.length - 1) / 2)];
  const example = total ? daysFor(template, total) : [];
  return (
    <div className="space-y-1 text-xs">
      <p className="text-muted-foreground">
        {template.products.length > 0
          ? `Offered first for: ${template.products.join(", ")}.`
          : "Offered for any kind of work."}{" "}
        Contractual durations: {template.durations.map((d) => `${d} days`).join(", ")}. Mobilization
        is the {template.mobilizationDays} days before the start and is not counted in them. Handing
        over is the last{" "}
        {template.handoverDaysShort === template.handoverDaysLong
          ? `${template.handoverDaysShort} days`
          : `${template.handoverDaysShort} days, or ${template.handoverDaysLong} from a duration of ${template.handoverLongFrom} days`}
        .
      </p>
      {total && (
        <p>
          <span className="text-muted-foreground">At {total} days, in days: </span>
          {example.map((bar) => `${bar.name} ${bar.days}`).join(" · ")}
        </p>
      )}
    </div>
  );
}

function TemplateForm({ initial, onDone }: { initial: Draft; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const key = draft.id ?? "new";

  const shareTotal = draft.activities.reduce((sum, a) => sum + (Number(a.share) || 0), 0);

  function setActivity(index: number, patch: Partial<Draft["activities"][number]>) {
    setDraft((current) => ({
      ...current,
      activities: current.activities.map((a, i) => (i === index ? { ...a, ...patch } : a)),
    }));
  }
  function moveActivity(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.activities.length) return;
    setDraft((current) => {
      const next = [...current.activities];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, activities: next };
    });
  }

  function save() {
    setProblem(null);
    const payload = toPayload(draft);
    const check = saveScheduleTemplateSchema.safeParse(payload);
    if (!check.success) {
      setProblem(check.error.issues[0]?.message ?? "Something in the template is not right.");
      return;
    }
    startTransition(async () => {
      const result = await saveScheduleTemplate(payload);
      if (!result.ok) {
        setProblem(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(`Template "${payload.name.trim()}" saved.`);
      onDone();
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`tn-${key}`} className="text-xs">
            Name
          </Label>
          <Input
            id={`tn-${key}`}
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            placeholder="e.g. Building works: full build"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`tp-${key}`} className="text-xs">
            Offered first for these products (scope of work), separated by commas
          </Label>
          <Input
            id={`tp-${key}`}
            value={draft.products}
            onChange={(event) => setDraft({ ...draft, products: event.target.value })}
            placeholder="e.g. Unit Extension, Outdoor Room"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`td-${key}`} className="text-xs">
            Contractual durations to offer, in days, separated by commas
          </Label>
          <Input
            id={`td-${key}`}
            value={draft.durations}
            onChange={(event) => setDraft({ ...draft, durations: event.target.value })}
            placeholder="e.g. 120, 150, 180"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`tm-${key}`} className="text-xs">
            Mobilization before the start, in days (0 for none)
          </Label>
          <Input
            id={`tm-${key}`}
            type="number"
            min={0}
            max={365}
            value={draft.mobilizationDays}
            onChange={(event) => setDraft({ ...draft, mobilizationDays: event.target.value })}
            className="w-28"
          />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium">Handing over, the last days of the duration</p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Input
            type="number"
            min={0}
            max={90}
            value={draft.handoverDaysShort}
            onChange={(event) => setDraft({ ...draft, handoverDaysShort: event.target.value })}
            aria-label="Handing over days for a shorter duration"
            className="h-8 w-20"
          />
          <span>days, or</span>
          <Input
            type="number"
            min={0}
            max={90}
            value={draft.handoverDaysLong}
            onChange={(event) => setDraft({ ...draft, handoverDaysLong: event.target.value })}
            aria-label="Handing over days for a longer duration"
            className="h-8 w-20"
          />
          <span>days when the duration is at least</span>
          <Input
            type="number"
            min={1}
            max={1500}
            value={draft.handoverLongFrom}
            onChange={(event) => setDraft({ ...draft, handoverLongFrom: event.target.value })}
            aria-label="Duration the longer handing over starts from"
            className="h-8 w-24"
          />
          <span>days (0 for no handing over)</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium">
          Activities between the start and handing over, in order, with each one&apos;s share of the
          days
        </p>
        <ul className="space-y-1.5">
          {draft.activities.map((activity, index) => (
            <li key={index} className="flex items-center gap-1">
              <Input
                value={activity.name}
                onChange={(event) => setActivity(index, { name: event.target.value })}
                placeholder="Activity, e.g. Concrete Works"
                aria-label={`Activity ${index + 1}`}
                className="h-8"
              />
              <Input
                type="number"
                min={0}
                step="any"
                value={activity.share}
                onChange={(event) => setActivity(index, { share: event.target.value })}
                placeholder="Share"
                aria-label={`Share of activity ${index + 1}`}
                className="h-8 w-20 shrink-0"
              />
              <span className="text-muted-foreground w-10 shrink-0 text-right text-xs tabular-nums">
                {shareTotal > 0 && Number(activity.share) > 0
                  ? `${Math.round((Number(activity.share) / shareTotal) * 100)}%`
                  : ""}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Move up"
                onClick={() => moveActivity(index, -1)}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Move down"
                onClick={() => moveActivity(index, 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Remove activity"
                onClick={() =>
                  setDraft({
                    ...draft,
                    activities: draft.activities.filter((_, i) => i !== index),
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground text-xs">
          The shares are weights: they do not have to add up to 100. The percentage beside each one
          is what it comes to.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            setDraft({ ...draft, activities: [...draft.activities, { name: "", share: "" }] })
          }
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add activity
        </Button>
      </div>

      {problem && <p className="text-destructive text-xs">{problem}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save template"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function TemplateList({
  templates,
  canEdit,
}: {
  templates: ScheduleTemplate[];
  canEdit: boolean;
}) {
  // The id being edited, "new" for a new one, null for none.
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(template: ScheduleTemplate) {
    if (
      !window.confirm(
        `Remove the template "${template.name}"? Schedules already built from it stay as they are.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await deleteScheduleTemplate({ id: template.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Template "${template.name}" removed.`);
    });
  }

  return (
    <div className="space-y-3">
      {templates.length === 0 && <p className="text-muted-foreground text-sm">No templates yet.</p>}
      {templates.map((template) => (
        <section key={template.id} className="space-y-2 rounded-md border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{template.name}</h2>
            {canEdit && editing !== template.id && (
              <div className="flex gap-1">
                <Button variant="outline" size="sm" onClick={() => setEditing(template.id)}>
                  Change
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(template)}
                  disabled={pending}
                >
                  Remove
                </Button>
              </div>
            )}
          </div>
          {editing === template.id ? (
            <TemplateForm initial={toDraft(template)} onDone={() => setEditing(null)} />
          ) : (
            <TemplateSummary template={template} />
          )}
        </section>
      ))}

      {canEdit &&
        (editing === "new" ? (
          <section className="space-y-2 rounded-md border border-dashed p-3">
            <h2 className="text-sm font-semibold">New template</h2>
            <TemplateForm initial={EMPTY} onDone={() => setEditing(null)} />
          </section>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add a template
          </Button>
        ))}
    </div>
  );
}

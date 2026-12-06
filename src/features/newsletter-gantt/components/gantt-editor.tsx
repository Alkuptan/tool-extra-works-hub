"use client";

/**
 * Build a quotation's Gantt schedule by hand, once — then it is saved, comes
 * back every cycle, and can be changed whenever the schedule moves.
 *
 * The activity list is plain local state rather than a form library: rows are
 * added, removed and reordered, which is exactly the case a field array makes
 * awkward. Validation uses the SAME Zod schema the server action uses, so the
 * message the owner sees is the message the server would have given.
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Copy, LayoutTemplate, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comfortableBarCount } from "@/lib/newsletter/gantt-geometry";
import { addCalendarDays, diffCalendarDays, fromIsoDate, toIsoDate } from "@/lib/newsletter/dates";
import { insertPause, shiftActivityDates } from "@/lib/newsletter/schedule-shift";
import {
  buildFromTemplate,
  handoverDaysFor,
  templatesForScope,
  type ScheduleTemplate,
} from "@/lib/newsletter/schedule-template";
import { deleteGanttSchedule, saveGanttSchedule } from "../actions";
import { saveGanttScheduleSchema, type GanttTone } from "../schema";

/**
 * How many bars the chart shows at its comfortable spacing.
 *
 * Asked of the geometry rather than re-derived here. This was a local sum over
 * the panel height and the bar gap, which quietly went wrong the moment the
 * spacing changed in `gantt-geometry.ts` — it warned at nine bars while the
 * chart was comfortable to twelve.
 */
const COMFORTABLE_BARS = comfortableBarCount();

interface ActivityDraft {
  name: string;
  startDate: string;
  finishDate: string;
  tone: GanttTone;
}

/** A schedule from another unit with the same scope of work. */
export interface ReusableOption {
  quotationId: string;
  quoteNumber: string;
  scopeOfWork: string;
  unitDisplayName: string;
  rowLabel: string;
  activities: ActivityDraft[];
}

export interface GanttEditorProps {
  quotationId: string;
  quoteNumber: string;
  /** Falls back to this when the band label is left blank. */
  scopeOfWork: string;
  initialRowLabel: string;
  initialActivities: ActivityDraft[];
  /** The quotation's own dates, used to seed a first bar worth editing. */
  plannedStartDate: string | null;
  maxContractualDate: string | null;
  hasSchedule: boolean;
  /** Schedules on other units doing the same kind of work. */
  reusable?: ReusableOption[];
  /** The timeline templates (Newsletters → Templates). */
  templates?: ScheduleTemplate[];
}

export function GanttEditor({
  quotationId,
  quoteNumber,
  scopeOfWork,
  initialRowLabel,
  initialActivities,
  plannedStartDate,
  maxContractualDate,
  hasSchedule,
  reusable = [],
  templates = [],
}: GanttEditorProps) {
  const [open, setOpen] = useState(false);
  const [rowLabel, setRowLabel] = useState(initialRowLabel || scopeOfWork);
  const [activities, setActivities] = useState<ActivityDraft[]>(initialActivities);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Copying a schedule from another unit.
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState(reusable[0]?.quotationId ?? "");
  // Default to this quotation's own planned start — usually exactly right.
  const [copyStart, setCopyStart] = useState(plannedStartDate ?? "");

  function applyCopy() {
    const source = reusable.find((option) => option.quotationId === copyFrom);
    if (!source) return;
    if (!copyStart) {
      setProblem("Choose the date this unit's work starts.");
      return;
    }
    setProblem(null);
    // Every date moves by the same offset, so activity lengths and the gaps
    // between them survive the copy. Everything stays editable afterwards.
    setActivities(shiftActivityDates(source.activities, copyStart));
    setRowLabel(source.rowLabel || scopeOfWork);
    setCopyOpen(false);
    toast.success(
      `Copied ${source.activities.length} bars from ${source.unitDisplayName} and moved them to start ${copyStart}. Adjust anything that does not fit, then save.`,
    );
  }

  // Filling the schedule from a template: a kind of work, a total duration.
  const offered = templatesForScope(templates, scopeOfWork);
  // The quotation's own duration, when it has both dates: usually the right total.
  const ownDays = (() => {
    const from = plannedStartDate ? fromIsoDate(plannedStartDate) : null;
    const to = maxContractualDate ? fromIsoDate(maxContractualDate) : null;
    if (!from || !to) return null;
    const days = diffCalendarDays(from, to);
    return days >= 1 ? days : null;
  })();
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateId, setTemplateId] = useState((offered.own[0] ?? offered.others[0])?.id ?? "");
  const [templateStart, setTemplateStart] = useState(plannedStartDate ?? "");
  // "own" = the quotation's own duration, "other" = typed, otherwise a number.
  const [templateTotal, setTemplateTotal] = useState(ownDays ? "own" : "");
  const [templateOther, setTemplateOther] = useState("");
  const template = templates.find((option) => option.id === templateId) ?? null;
  const templateDays =
    templateTotal === "own"
      ? ownDays
      : templateTotal === "other"
        ? Number(templateOther) || null
        : Number(templateTotal) ||
          // Nothing chosen yet: the middle of what the template offers.
          (template
            ? (template.durations[Math.floor((template.durations.length - 1) / 2)] ?? null)
            : null);
  const templateFinish = (() => {
    const from = templateStart ? fromIsoDate(templateStart) : null;
    if (!from || !templateDays || templateDays < 1) return null;
    return toIsoDate(addCalendarDays(from, Math.round(templateDays)));
  })();

  function applyTemplate() {
    if (!template) return;
    if (!templateStart) {
      setProblem("Choose the date this unit's work starts.");
      return;
    }
    if (!templateDays || templateDays < 1 || templateDays > 1500) {
      setProblem("Give the contractual duration in days, between 1 and 1,500.");
      return;
    }
    const bars = buildFromTemplate(template, templateStart, templateDays);
    if (!bars) {
      setProblem("That template has no activities to lay out.");
      return;
    }
    setProblem(null);
    setActivities(bars);
    setTemplateOpen(false);
    toast.success(
      `${bars.length} bars filled in from "${template.name}": mobilization from ${bars[0].startDate}, then ${Math.round(templateDays)} days finishing ${templateFinish}. Adjust anything that does not fit, then save.`,
    );
  }

  function addActivity() {
    // Seed from the previous bar's finish, or from the quotation's own dates —
    // an empty form is far more work than one row to edit.
    const last = activities[activities.length - 1];
    const start = last?.finishDate ?? plannedStartDate ?? "";
    const finish = last?.finishDate ?? maxContractualDate ?? start;
    setActivities((current) => [
      ...current,
      { name: "", startDate: start, finishDate: finish, tone: "normal" },
    ]);
  }

  // A hold (or any pause) put into the schedule: what comes after it moves.
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseName, setPauseName] = useState("Hold");
  const [pauseStart, setPauseStart] = useState("");
  const [pauseFinish, setPauseFinish] = useState("");

  function applyPause() {
    if (!pauseStart || !pauseFinish) {
      setProblem("Choose the first and the last day of the hold.");
      return;
    }
    const result = insertPause(
      activities,
      { startIso: pauseStart, finishIso: pauseFinish },
      (startDate, finishDate): ActivityDraft => ({
        name: pauseName.trim() || "Hold",
        startDate,
        finishDate,
        tone: "attention",
      }),
    );
    if (!result) {
      setProblem("The last day of the hold cannot be before its first day.");
      return;
    }
    setProblem(null);
    setActivities(result.activities);
    setPauseOpen(false);
    setPauseStart("");
    setPauseFinish("");
    const parts = [
      `${result.pushed} later activit${result.pushed === 1 ? "y" : "ies"} moved`,
      result.split > 0 ? `${result.split} split in two around the hold` : "",
      result.restarted > 0 ? "mobilization starts again after it" : "",
    ].filter(Boolean);
    toast.success(
      `${result.days} day${result.days === 1 ? "" : "s"} of hold added: ${parts.join(", ")}. Check the dates, then save.`,
    );
  }

  function update(index: number, patch: Partial<ActivityDraft>) {
    setActivities((current) =>
      current.map((activity, i) => (i === index ? { ...activity, ...patch } : activity)),
    );
  }

  function remove(index: number) {
    setActivities((current) => current.filter((_, i) => i !== index));
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= activities.length) return;
    setActivities((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function save() {
    setProblem(null);
    const payload = { quotationId, rowLabel, activities };
    // Check with the shared schema first so the owner gets the message straight
    // away rather than after a round trip.
    const check = saveGanttScheduleSchema.safeParse(payload);
    if (!check.success) {
      const message = check.error.issues[0]?.message ?? "Something in the schedule is not right.";
      setProblem(message);
      return;
    }

    startTransition(async () => {
      const result = await saveGanttSchedule(payload);
      if (!result.ok) {
        setProblem(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(
        activities.length === 0
          ? `Quotation ${quoteNumber} now has no schedule, so this unit uses the photo layout.`
          : `Schedule saved for quotation ${quoteNumber}.`,
      );
    });
  }

  function clearSchedule() {
    startTransition(async () => {
      const result = await deleteGanttSchedule({ quotationId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setActivities([]);
      toast.success(`Schedule removed from quotation ${quoteNumber}.`);
    });
  }

  if (!open) {
    return (
      <div className="space-y-1">
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          {hasSchedule
            ? `Edit schedule (${initialActivities.length} bars)`
            : `Build a time schedule for ${quoteNumber}`}
        </Button>
        {/* Worth knowing before opening the editor: there is something to copy. */}
        {!hasSchedule && templates.length > 0 && (
          <p className="text-muted-foreground text-xs">
            {offered.own.length > 0
              ? `${offered.own.length} ${scopeOfWork} template${offered.own.length === 1 ? "" : "s"} ready to use.`
              : "Templates are ready to use."}
          </p>
        )}
        {!hasSchedule && reusable.length > 0 && (
          <p className="text-muted-foreground text-xs">
            {reusable.length} existing {scopeOfWork || "similar"} schedule
            {reusable.length === 1 ? "" : "s"} can be copied and re-dated.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Schedule for {quoteNumber}</p>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>

      {/* Fill the bars from a template: the kind of work and a total duration. */}
      {templates.length > 0 && !templateOpen && (
        <Button variant="secondary" size="sm" onClick={() => setTemplateOpen(true)}>
          <LayoutTemplate className="mr-1 h-3.5 w-3.5" />
          Use a template
        </Button>
      )}

      {templateOpen && (
        <div className="bg-muted/40 space-y-2 rounded border p-2">
          <p className="text-xs font-medium">Fill the schedule from a template</p>
          <div className="space-y-1">
            <Label htmlFor={`tpl-${quotationId}`} className="text-xs">
              Template
            </Label>
            <select
              id={`tpl-${quotationId}`}
              value={templateId}
              onChange={(event) => {
                setTemplateId(event.target.value);
                // A number from the last template may not be offered by this one.
                if (templateTotal !== "own" && templateTotal !== "other") setTemplateTotal("");
              }}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              {offered.own.length > 0 && (
                <optgroup label={`For ${scopeOfWork}`}>
                  {offered.own.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={offered.own.length > 0 ? "Other templates" : "Templates"}>
                {offered.others.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`tpl-start-${quotationId}`} className="text-xs">
                Work starts on
              </Label>
              <Input
                id={`tpl-start-${quotationId}`}
                type="date"
                value={templateStart}
                onChange={(event) => setTemplateStart(event.target.value)}
                className="h-8 w-[9.5rem]"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`tpl-total-${quotationId}`} className="text-xs">
                Contractual duration
              </Label>
              <select
                id={`tpl-total-${quotationId}`}
                value={templateTotal || String(templateDays ?? "")}
                onChange={(event) => setTemplateTotal(event.target.value)}
                className="border-input bg-background h-8 rounded-md border px-2 text-sm"
              >
                {ownDays && <option value="own">{ownDays} days (this quotation&apos;s own)</option>}
                {(template?.durations ?? []).map((days) => (
                  <option key={days} value={String(days)}>
                    {days} days
                  </option>
                ))}
                <option value="other">Other…</option>
              </select>
            </div>
            {templateTotal === "other" && (
              <div className="space-y-1">
                <Label htmlFor={`tpl-other-${quotationId}`} className="text-xs">
                  Days
                </Label>
                <Input
                  id={`tpl-other-${quotationId}`}
                  type="number"
                  min={1}
                  max={1500}
                  value={templateOther}
                  onChange={(event) => setTemplateOther(event.target.value)}
                  className="h-8 w-24"
                />
              </div>
            )}
          </div>
          {template && (
            <p className="text-muted-foreground text-xs">
              {template.mobilizationDays > 0
                ? `Mobilization is the ${template.mobilizationDays} days before the start and is not counted in the duration. Then `
                : ""}
              {template.activities.map((activity) => activity.name).join(", ")}
              {templateDays && handoverDaysFor(template, templateDays) > 0
                ? `, and Handing Over for the last ${handoverDaysFor(template, templateDays)} days`
                : ""}
              {templateFinish ? `. Finishes ${templateFinish}` : ""}.
              {activities.length > 0
                ? ` This replaces the ${activities.length} bar${activities.length === 1 ? "" : "s"} here.`
                : ""}{" "}
              Nothing is kept until you save.
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" onClick={applyTemplate} disabled={!template}>
              Fill the schedule
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setTemplateOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Reuse a schedule from another unit doing the same kind of work. */}
      {reusable.length > 0 && !copyOpen && (
        <Button variant="secondary" size="sm" onClick={() => setCopyOpen(true)}>
          <Copy className="mr-1 h-3.5 w-3.5" />
          Copy a {scopeOfWork || "similar"} schedule ({reusable.length} available)
        </Button>
      )}

      {copyOpen && (
        <div className="bg-muted/40 space-y-2 rounded border p-2">
          <p className="text-xs font-medium">
            Copy a schedule and move it to this unit&apos;s dates
          </p>
          <div className="space-y-1">
            <Label htmlFor={`copy-src-${quotationId}`} className="text-xs">
              Copy from
            </Label>
            <select
              id={`copy-src-${quotationId}`}
              value={copyFrom}
              onChange={(event) => setCopyFrom(event.target.value)}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              {reusable.map((option) => (
                <option key={option.quotationId} value={option.quotationId}>
                  {option.unitDisplayName} — {option.scopeOfWork} ({option.activities.length} bars)
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`copy-start-${quotationId}`} className="text-xs">
              Start this unit&apos;s work on
            </Label>
            <Input
              id={`copy-start-${quotationId}`}
              type="date"
              value={copyStart}
              onChange={(event) => setCopyStart(event.target.value)}
              className="h-8 w-[9.5rem]"
            />
          </div>
          <p className="text-muted-foreground text-xs">
            Every activity keeps its length and its gap, so only the dates move. You can change
            anything afterwards.
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={applyCopy}>
              Copy and re-date
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCopyOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor={`label-${quotationId}`} className="text-xs">
          Band label
        </Label>
        <Input
          id={`label-${quotationId}`}
          value={rowLabel}
          onChange={(event) => setRowLabel(event.target.value)}
          placeholder={scopeOfWork}
        />
      </div>

      {activities.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          No bars yet. This unit will use the photo layout until you add some.
        </p>
      ) : (
        <ul className="space-y-2">
          {activities.map((activity, index) => (
            <li key={index} className="space-y-1.5 rounded border p-2">
              <div className="flex items-center gap-1">
                <Input
                  value={activity.name}
                  onChange={(event) => update(index, { name: event.target.value })}
                  placeholder="Activity, e.g. Concrete Works"
                  className="h-8"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  aria-label="Move up"
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  aria-label="Move down"
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  aria-label="Remove activity"
                  onClick={() => remove(index)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={activity.startDate}
                  onChange={(event) => update(index, { startDate: event.target.value })}
                  className="h-8 w-[9.5rem]"
                  aria-label="Start date"
                />
                <span className="text-muted-foreground text-xs">to</span>
                <Input
                  type="date"
                  value={activity.finishDate}
                  onChange={(event) => update(index, { finishDate: event.target.value })}
                  className="h-8 w-[9.5rem]"
                  aria-label="Finish date"
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                  <Checkbox
                    checked={activity.tone === "attention"}
                    onCheckedChange={(checked) =>
                      update(index, { tone: checked === true ? "attention" : "normal" })
                    }
                  />
                  {/* The orange bar in the samples, e.g. "Pending Neighbour consent". */}
                  Needs attention
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Past this the bars have to thin out to stay inside the chart. Better
          said here than discovered on an exported slide. */}
      {activities.length > COMFORTABLE_BARS && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {activities.length} bars is more than the chart shows comfortably — above{" "}
          {COMFORTABLE_BARS} they get thinner and harder to read. Consider combining some.
        </p>
      )}

      {pauseOpen && (
        <div className="space-y-2 rounded border border-dashed p-2">
          <p className="text-xs font-medium">Add a hold and push what comes after it</p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={`pause-name-${quotationId}`} className="text-xs">
                Called
              </Label>
              <Input
                id={`pause-name-${quotationId}`}
                value={pauseName}
                onChange={(event) => setPauseName(event.target.value)}
                className="h-8 w-40"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`pause-start-${quotationId}`} className="text-xs">
                First day of the hold
              </Label>
              <Input
                id={`pause-start-${quotationId}`}
                type="date"
                value={pauseStart}
                onChange={(event) => setPauseStart(event.target.value)}
                className="h-8 w-[9.5rem]"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`pause-finish-${quotationId}`} className="text-xs">
                Last day of the hold
              </Label>
              <Input
                id={`pause-finish-${quotationId}`}
                type="date"
                value={pauseFinish}
                min={pauseStart || undefined}
                onChange={(event) => setPauseFinish(event.target.value)}
                className="h-8 w-[9.5rem]"
              />
            </div>
          </div>
          <p className="text-muted-foreground text-xs">
            Activities that start on or after the first day move later by the length of the hold,
            keeping their own length. One that is under way is split in two: the part before the
            hold stays, and the rest starts the day after the hold ends. A hold during mobilization
            makes mobilization start again after it. Earlier ones are not touched. You can change
            anything afterwards, and nothing is kept until you save.
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={applyPause}>
              Add the hold and move the dates
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPauseOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {problem && <p className="text-destructive text-xs">{problem}</p>}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={addActivity}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add activity
        </Button>
        {activities.length > 0 && !pauseOpen && (
          <Button variant="outline" size="sm" onClick={() => setPauseOpen(true)}>
            Add a hold
          </Button>
        )}
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save schedule"}
        </Button>
        {hasSchedule && (
          <Button variant="ghost" size="sm" onClick={clearSchedule} disabled={pending}>
            Remove schedule
          </Button>
        )}
      </div>
    </div>
  );
}

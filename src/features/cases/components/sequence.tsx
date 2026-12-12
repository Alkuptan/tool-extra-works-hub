"use client";

import { useState, useTransition } from "react";
import Link from "@/components/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { formatDate } from "@/lib/format";
import { removeCaseLink, setCaseLink } from "../actions";
import { handSetText } from "../sequence-text";
import {
  CASE_LINK_LABELS,
  CASE_LINK_RELATIONS,
  CASE_LINK_SHORT,
  type CaseLinkRelation,
} from "../schema";

type Link_ = {
  predecessorId: string;
  predecessorRef: string;
  predecessorScope: string | null;
  relation: CaseLinkRelation;
  lagDays: number;
};
type Option = {
  id: string;
  caseRef: string;
  scope: string | null;
  plannedStart: string | null;
  plannedFinish: string | null;
};

function gapText(days: number): string {
  if (days === 0) return "no gap";
  const n = Math.abs(days);
  return `${n} day${n === 1 ? "" : "s"} ${days > 0 ? "later" : "earlier"}`;
}

/**
 * Sequence of works on the case page (plan 032): which case this one follows,
 * how, and by how many days. Everyone reads it; an admin sets or removes it.
 */
export function SequenceOfWorks({
  caseId,
  link,
  followers,
  options,
  canSet,
  handSet,
}: {
  caseId: string;
  link: Link_ | null;
  followers: { id: string; caseRef: string }[];
  options: Option[];
  canSet: boolean;
  /** the case's planned dates when they were set by hand: those win over a link */
  handSet: { start: string | null; finish: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [predecessorId, setPredecessorId] = useState(link?.predecessorId ?? "");
  const [relation, setRelation] = useState<CaseLinkRelation>(link?.relation ?? "FS");
  const [lag, setLag] = useState(String(link?.lagDays ?? 0));
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const chosen = options.find((option) => option.id === predecessorId);
  const lagDays = Number(lag);
  const valid =
    predecessorId !== "" &&
    Number.isInteger(lagDays) &&
    lag.trim() !== "" &&
    note.trim().length >= 3;

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setCaseLink({ caseId, predecessorId, relation, lagDays, note });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Sequence saved. The dates now follow the other case.");
      setOpen(false);
      setNote("");
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await removeCaseLink({ caseId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Sequence removed. The dates are back on this case's own rules.");
      setOpen(false);
    });
  }

  if (!link && followers.length === 0 && !(canSet && options.length > 0)) return null;
  const byHand = handSetText(handSet);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <span className="font-medium">Sequence of works</span>
      {link ? (
        <span>
          Follows{" "}
          <Link href={`/cases/${link.predecessorId}`} className="font-medium hover:underline">
            {link.predecessorRef}
          </Link>
          {link.predecessorScope ? ` (${link.predecessorScope})` : ""},{" "}
          {CASE_LINK_SHORT[link.relation]}, {gapText(link.lagDays)}. No mobilization is added.
        </span>
      ) : (
        <span className="text-muted-foreground">Does not follow another case.</span>
      )}
      {link && byHand ? (
        // a date set by hand wins over the link (DECISIONS 0048): say so, or
        // the link looks as if it were moving a date it does not move
        <span className="basis-full text-amber-700 dark:text-amber-500" data-sequence-warning>
          {byHand} set by hand on this case, so{" "}
          {handSet.start && handSet.finish ? "they do" : "it does"} not follow {link.predecessorRef}
          .
          {canSet ? " Clear the date (Planned start / Planned finish below) to let it follow." : ""}
        </span>
      ) : null}
      {followers.length > 0 ? (
        <span className="text-muted-foreground">
          Followed by{" "}
          {followers.map((follower, index) => (
            <span key={follower.id}>
              {index > 0 ? ", " : ""}
              <Link href={`/cases/${follower.id}`} className="hover:underline">
                {follower.caseRef}
              </Link>
            </span>
          ))}
          .
        </span>
      ) : null}
      {canSet && options.length > 0 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          {link ? "Change" : "Follow another case"}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={save} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Sequence of works</DialogTitle>
              <DialogDescription>
                This case&apos;s planned dates will follow the other case and move with it, with no
                mobilization added. A date set by hand on this case still wins.
              </DialogDescription>
              {byHand ? (
                <p className="text-sm text-amber-700 dark:text-amber-500">
                  {byHand} set by hand on this case and will stay as{" "}
                  {handSet.start && handSet.finish ? "they are" : "it is"}: clear{" "}
                  {handSet.start && handSet.finish ? "them" : "it"} afterwards if the link should
                  move {handSet.start && handSet.finish ? "them" : "it"}.
                </p>
              ) : null}
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sequence-case">Follows</Label>
              <NativeSelect
                id="sequence-case"
                value={predecessorId}
                onChange={(event) => setPredecessorId(event.target.value)}
                required
              >
                <option value="">Choose a case of this unit</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.caseRef}
                    {option.scope ? ` · ${option.scope}` : ""}
                  </option>
                ))}
              </NativeSelect>
              {chosen ? (
                <p className="text-xs text-muted-foreground">
                  Planned {formatDate(chosen.plannedStart)} to {formatDate(chosen.plannedFinish)}.
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sequence-relation">How</Label>
              <NativeSelect
                id="sequence-relation"
                value={relation}
                onChange={(event) => setRelation(event.target.value as CaseLinkRelation)}
              >
                {CASE_LINK_RELATIONS.map((value) => (
                  <option key={value} value={value}>
                    {CASE_LINK_LABELS[value]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sequence-lag">Gap in days (0 for none, minus for an overlap)</Label>
              <Input
                id="sequence-lag"
                type="number"
                step={1}
                min={-365}
                max={730}
                value={lag}
                onChange={(event) => setLag(event.target.value)}
                className="w-32"
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sequence-note">Why (kept in the history)</Label>
              <Textarea
                id="sequence-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                required
                minLength={3}
                maxLength={500}
              />
            </div>
            <DialogFooter>
              {link ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto text-destructive"
                  onClick={remove}
                  disabled={isPending}
                >
                  Remove the sequence
                </Button>
              ) : null}
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending || !valid}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

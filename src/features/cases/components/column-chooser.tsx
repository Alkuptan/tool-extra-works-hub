"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { saveCaseColumns } from "../actions";
import {
  CASE_COLUMNS,
  ENTRY_COLUMN,
  STANDARD_COLUMNS,
  columnsToKeep,
  type CaseColumn,
  type CaseColumnKey,
} from "../columns";

/**
 * Each person's own columns for All cases: tick to show, arrows to reorder,
 * "Standard view" to go back. Saved in this browser only. The box progress is
 * typed in is listed only for those who have it: it moves, it is never hidden
 * and never first (plan 070). Ticks and arrows only change the menu: the list
 * is drawn again once, when the menu closes (plan 071).
 */
export function ColumnChooser({ current: saved }: { current: CaseColumnKey[] }) {
  const [isPending, startTransition] = useTransition();
  // what the person has arranged in the open menu and not yet applied
  const [draft, setDraft] = useState<CaseColumnKey[] | null>(null);
  const current = draft ?? saved;
  const changed = draft !== null && draft.join(".") !== saved.join(".");

  function apply(next: CaseColumnKey[]) {
    startTransition(async () => {
      const result = await saveCaseColumns({ columns: next });
      if (!result.ok) toast.error(result.error);
      setDraft(null);
    });
  }

  // a tick or an arrow: kept in the menu until it closes
  const save = setDraft;

  function closed(open: boolean) {
    if (open) return;
    if (changed && draft) apply(draft);
    else setDraft(null);
  }

  function toggle(key: CaseColumnKey) {
    if (key === ENTRY_COLUMN) return;
    if (current.includes(key)) {
      if (plain.length > 1) save(current.filter((k) => k !== key));
    } else {
      // a new column goes last, before the progress box when that is the last one
      const keep = columnsToKeep(current);
      save([...keep, key, ...current.slice(keep.length)]);
    }
  }

  function move(key: CaseColumnKey, by: -1 | 1) {
    const from = current.indexOf(key);
    const to = from + by;
    if (from < 0 || to < 0 || to >= current.length) return;
    if (next0(from, to) === ENTRY_COLUMN) return;
    const next = [...current];
    [next[from], next[to]] = [next[to], next[from]];
    save(next);
  }

  const label = (key: CaseColumnKey) => {
    const column: CaseColumn | undefined = CASE_COLUMNS.find((c) => c.key === key);
    return column?.menuLabel ?? column?.label ?? key;
  };
  // the columns a person may hide: everything but the progress box
  const plain = current.filter((k) => k !== ENTRY_COLUMN);
  const hidden = CASE_COLUMNS.map((c) => c.key).filter(
    (k) => k !== ENTRY_COLUMN && !current.includes(k),
  );
  const isStandard = columnsToKeep(current).join(".") === STANDARD_COLUMNS.join(".");
  const savedStandard = columnsToKeep(saved).join(".") === STANDARD_COLUMNS.join(".");
  // which column a move would leave in the first place
  function next0(from: number, to: number): CaseColumnKey {
    if (to === 0) return current[from];
    if (from === 0) return current[to];
    return current[0];
  }

  return (
    <DropdownMenu onOpenChange={closed}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={isPending}>
          <Columns3 className="mr-1 h-4 w-4" />
          Columns{savedStandard ? "" : " (my view)"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-72 overflow-y-auto p-2">
        <DropdownMenuLabel>Shown, in this order</DropdownMenuLabel>
        {current.map((key, index) => (
          <div key={key} className="flex items-center gap-2 px-2 py-1 text-sm">
            <Checkbox
              id={`col-${key}`}
              checked
              disabled={key === ENTRY_COLUMN || plain.length === 1}
              onCheckedChange={() => toggle(key)}
            />
            <label htmlFor={`col-${key}`} className="flex-1">
              {label(key)}
            </label>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={index === 0 || next0(index, index - 1) === ENTRY_COLUMN}
              aria-label={`Move ${label(key)} earlier`}
              onClick={() => move(key, -1)}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={index === current.length - 1 || next0(index, index + 1) === ENTRY_COLUMN}
              aria-label={`Move ${label(key)} later`}
              onClick={() => move(key, 1)}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        {hidden.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Not shown</DropdownMenuLabel>
            {hidden.map((key) => (
              <div key={key} className="flex items-center gap-2 px-2 py-1 text-sm">
                <Checkbox id={`col-${key}`} checked={false} onCheckedChange={() => toggle(key)} />
                <label htmlFor={`col-${key}`} className="flex-1">
                  {label(key)}
                </label>
              </div>
            ))}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <p className="px-2 py-1 text-xs text-muted-foreground" data-columns-note>
          {changed
            ? "The list changes when you close this menu."
            : "Arrange the columns, then close this menu."}
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start"
          disabled={isStandard}
          onClick={() => {
            setDraft(null);
            apply(STANDARD_COLUMNS);
          }}
        >
          Standard view
        </Button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

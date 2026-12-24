"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { readPick, tickedOf, writePick } from "@/lib/picks";

export type PickOption = { value: string; label: string };

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * A filter as a spreadsheet's tick list (plan 088): every value with a box,
 * a search, "Select all", and OK. Unticking a few of many filters them out;
 * ticking a few shows only those. The choice lives in the address.
 */
export function PickFilter({
  name,
  label,
  options,
  short = {},
  whenAll = "",
  whenNone,
  loose = false,
}: {
  /** The filter's name in the address. */
  name: string;
  label: string;
  options: PickOption[];
  /** Short names an address may carry, written out ("open" = the running statuses). */
  short?: Record<string, string[]>;
  /** What the address carries when every box is ticked (a list that opens filtered). */
  whenAll?: string;
  /** What an address with no value means, where the list opens filtered. */
  whenNone?: string;
  /** Capitals not minded when matching the address to the choices. */
  loose?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const all = useMemo(() => options.map((option) => option.value), [options]);
  const inAddress = searchParams.get(name) ?? whenNone ?? "";
  const applied = useMemo(() => {
    const pick = readPick(inAddress === whenAll ? "" : inAddress);
    const spelled = pick
      ? { ...pick, values: pick.values.flatMap((value) => short[value] ?? [value]) }
      : null;
    return tickedOf(all, spelled, loose ? sameText : undefined);
    // `short` is a fixed table of the caller
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, inAddress, whenAll, loose]);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<string>>(applied);
  const [search, setSearch] = useState("");

  const wanted = search.trim().toLowerCase();
  const shown = wanted
    ? options.filter((option) => option.label.toLowerCase().includes(wanted))
    : options;
  const shownOn = shown.filter((option) => draft.has(option.value)).length;

  function toggle(value: string) {
    const next = new Set(draft);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setDraft(next);
  }

  /** As a spreadsheet does: with a search typed, "Select all" is the values found. */
  function toggleShown() {
    const next = new Set(draft);
    const on = shownOn < shown.length;
    for (const option of shown) {
      if (on) next.add(option.value);
      else next.delete(option.value);
    }
    setDraft(next);
  }

  function apply(ticked: Set<string>) {
    const text = ticked.size === all.length ? whenAll : writePick(all, ticked);
    const params = new URLSearchParams(searchParams);
    if (text) params.set(name, text);
    else params.delete(name);
    params.delete("page");
    params.delete("show");
    setOpen(false);
    router.replace(`${pathname}?${params.toString()}`);
  }

  const filtered = applied.size < all.length;
  const only = options.find((option) => applied.has(option.value));
  const summary = !filtered
    ? "all"
    : short[inAddress]
      ? inAddress
      : applied.size === 1 && only
        ? only.label
        : all.length - applied.size <= applied.size
          ? `all but ${all.length - applied.size}`
          : `${applied.size} of ${all.length}`;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        // opened on what is applied; closed without OK, the ticks are dropped
        if (next) {
          setDraft(new Set(applied));
          setSearch("");
        }
        setOpen(next);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          aria-label={`${label}: ${summary}`}
          className={cn(
            "h-9 w-full min-w-0 justify-between gap-1 px-2.5 font-normal",
            filtered && "border-primary font-medium",
          )}
        >
          <span className="truncate">
            {label}: {summary}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 p-2" data-pick={name}>
        {options.length > 8 ? (
          <Input
            value={search}
            autoFocus
            placeholder={`Search ${label.toLowerCase()}`}
            className="mb-2 h-8"
            onChange={(event) => setSearch(event.target.value)}
            // the menu's own keys (type to jump, arrows) must not take the typing
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && draft.size > 0) apply(draft);
            }}
          />
        ) : null}
        <label className="flex items-center gap-2 px-2 py-1 text-sm font-medium">
          <Checkbox
            checked={shown.length > 0 && shownOn === shown.length}
            disabled={shown.length === 0}
            onCheckedChange={toggleShown}
          />
          {wanted ? "Select all found" : "Select all"}
        </label>
        <DropdownMenuSeparator />
        {/* a fixed height: OK stays in sight under a long list */}
        <div className="max-h-56 overflow-y-auto" data-pick-list>
          {shown.map((option) => (
            <label key={option.value} className="flex items-center gap-2 px-2 py-1 text-sm">
              <Checkbox
                checked={draft.has(option.value)}
                onCheckedChange={() => toggle(option.value)}
              />
              <span className="min-w-0 flex-1 break-words">{option.label}</span>
            </label>
          ))}
          {shown.length === 0 ? (
            <p className="px-2 py-1 text-sm text-muted-foreground">Nothing found.</p>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={!filtered && draft.size === all.length}
            onClick={() => apply(new Set(all))}
          >
            Clear
          </Button>
          <span className="text-xs text-muted-foreground">
            {draft.size} of {all.length}
          </span>
          <Button size="sm" disabled={draft.size === 0} onClick={() => apply(draft)}>
            OK
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

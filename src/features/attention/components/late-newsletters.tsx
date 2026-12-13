"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { dueNewsletters } from "../actions";
import { DueNewslettersTable, type DueNewsletterRow } from "./due-tables";

/** `rows` null: not arrived yet. `failed`: asked twice, no answer. */
type Late = { rows: DueNewsletterRow[] | null; failed: boolean };
const LateContext = createContext<Late>({ rows: null, failed: false });

/**
 * The newsletters due, asked for once the screen is shown (plan 061): the
 * number on the box, the group's total and the list all read them from here.
 * An effect, not a Suspense boundary (plan 058, DECISIONS 0071). The page
 * gives it a `key` that changes with each drawing, so a screen drawn again
 * asks again.
 */
export function LateNewsletters({ pm, children }: { pm: string; children: ReactNode }) {
  const [late, setLate] = useState<Late>({ rows: null, failed: false });
  useEffect(() => {
    let wanted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (again: boolean) => {
      const result = await dueNewsletters({ pm }).catch(() => null);
      if (!wanted) return;
      if (result?.ok) setLate({ rows: result.data, failed: false });
      // a read with no answer is tried once more by itself
      else if (again) timer = setTimeout(() => void ask(false), 2000);
      else setLate({ rows: null, failed: true });
    };
    void ask(true);
    return () => {
      wanted = false;
      clearTimeout(timer);
    };
  }, [pm]);
  return <LateContext.Provider value={late}>{children}</LateContext.Provider>;
}

/** What to print for a number that may not have arrived. */
function shownNumber(late: Late, base = 0): string {
  if (late.rows) return (base + late.rows.length).toLocaleString("en-GB");
  if (late.failed) return base ? `${base.toLocaleString("en-GB")}+` : "—";
  return base ? `${base.toLocaleString("en-GB")}…` : "…";
}

/** The number of newsletters due: on the box (`box`) or in a line of text. */
export function NewsletterNumber({ box }: { box?: boolean }) {
  const late = useContext(LateContext);
  const text = shownNumber(late);
  if (!box) return <span data-newsletters-due>{text}</span>;
  return (
    <span
      data-newsletters-due
      className={cn(
        "text-xl font-semibold tabular-nums",
        late.rows?.length !== undefined && late.rows.length > 0 ? "" : "text-muted-foreground",
      )}
    >
      {text}
    </span>
  );
}

/** A group's total: its cases' actions (`base`) plus the newsletters due. */
export function TotalWithNewsletters({ base }: { base: number }) {
  return <>{shownNumber(useContext(LateContext), base)}</>;
}

/** The list under the newsletters' box. */
export function NewsletterList() {
  const late = useContext(LateContext);
  if (late.rows && late.rows.length > 0) return <DueNewslettersTable rows={late.rows} />;
  return (
    <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
      {late.rows
        ? "Nothing here. Good."
        : late.failed
          ? "The newsletters due could not be read. Press Refresh at the top to try again."
          : "Working out the newsletters due…"}
    </p>
  );
}

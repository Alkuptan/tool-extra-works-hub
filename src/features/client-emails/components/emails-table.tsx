"use client";

import { PhoneCards } from "@/components/phone-cards";
import { useMemo, useState } from "react";
import Link from "@/components/link";
import { Input } from "@/components/ui/input";
import { SortableTh } from "@/components/sortable-th";
import { formatDate } from "@/lib/format";
import { sortRows, type SortOption, type SortState } from "@/lib/sort";

/** One line of the Emails screen: a client email on a case, or a unit's newsletter. */
export interface EmailRow {
  key: string;
  kind: "welcome" | "handover" | "newsletter";
  kindLabel: string;
  href: string;
  /** The case reference, or the unit's name for a newsletter. */
  ref: string;
  unit: string;
  client: string;
  pm: string;
  /** Due: days it has waited; null for a newsletter never sent. */
  daysWaiting: number | null;
  /** Sent: the day it was sent. */
  sentOn: string | null;
  /** Due newsletters: the latest one sent. */
  lastSent: string | null;
}

type Field = "ref" | "unit" | "client" | "pm" | "kind" | "waiting" | "lastSent" | "sent";

const SORTS = [
  { field: "ref", label: "Case / newsletter" },
  { field: "unit", label: "Unit" },
  { field: "client", label: "Client" },
  { field: "pm", label: "PM" },
  { field: "kind", label: "Email" },
  { field: "waiting", label: "Waiting", descendingFirst: true },
  { field: "lastSent", label: "Last newsletter", descendingFirst: true },
  { field: "sent", label: "Sent on", descendingFirst: true },
] as const satisfies readonly SortOption<Field>[];

const LIMIT = 500;

/** The Due or Sent list: type to search, click a heading to sort. */
export function EmailsTable({ rows, state }: { rows: EmailRow[]; state: "due" | "sent" }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<Field>>(
    state === "due"
      ? { field: "waiting", direction: "desc" }
      : { field: "sent", direction: "desc" },
  );

  const shown = useMemo(() => {
    const words = q.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matched =
      words.length === 0
        ? rows
        : rows.filter((row) => {
            const text =
              `${row.ref} ${row.unit} ${row.client} ${row.pm} ${row.kindLabel}`.toLocaleLowerCase();
            return words.every((word) => text.includes(word));
          });
    return sortRows(
      matched,
      (row) => {
        switch (sort.field) {
          case "unit":
            return row.unit;
          case "client":
            return row.client;
          case "pm":
            return row.pm;
          case "kind":
            return row.kindLabel;
          case "waiting":
            return row.daysWaiting;
          case "lastSent":
            return row.lastSent;
          case "sent":
            return row.sentOn;
          default:
            return row.ref;
        }
      },
      sort.direction,
      (row) => row.ref,
    );
  }, [rows, q, sort]);

  const th = (field: Field, label: string, align: "left" | "right" = "left") => (
    <SortableTh
      field={field}
      label={label}
      options={SORTS}
      sort={sort}
      onSort={setSort}
      align={align}
    />
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search"
          placeholder="Search case, unit, client or PM"
          className="max-w-sm"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          {shown.length === rows.length
            ? `${rows.length.toLocaleString("en-GB")} listed`
            : `${shown.length.toLocaleString("en-GB")} of ${rows.length.toLocaleString("en-GB")}`}
        </p>
      </div>
      <PhoneCards className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[980px] table-fixed text-sm">
          <colgroup>
            <col style={{ width: "190px" }} />
            <col style={{ width: "120px" }} />
            <col style={{ width: "200px" }} />
            <col style={{ width: "160px" }} />
            <col style={{ width: "130px" }} />
            <col style={{ width: "130px" }} />
            {state === "due" ? <col style={{ width: "130px" }} /> : null}
          </colgroup>
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              {th("ref", "Case / newsletter")}
              {th("unit", "Unit")}
              {th("client", "Client")}
              {th("pm", "PM")}
              {th("kind", "Email")}
              {state === "due" ? th("waiting", "Waiting") : th("sent", "Sent on")}
              {state === "due" ? th("lastSent", "Last newsletter") : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.length === 0 ? (
              <tr>
                <td
                  colSpan={state === "due" ? 7 : 6}
                  className="h-24 text-center text-muted-foreground"
                >
                  {rows.length > 0
                    ? "Nothing matches the search."
                    : state === "due"
                      ? "Nothing is due."
                      : "Nothing sent yet."}
                </td>
              </tr>
            ) : (
              shown.slice(0, LIMIT).map((row) => (
                <tr key={row.key}>
                  <td className="truncate p-2">
                    <Link href={row.href} className="font-medium hover:underline">
                      {row.ref}
                    </Link>
                  </td>
                  <td className="truncate p-2">{row.unit || "—"}</td>
                  <td className="truncate p-2" title={row.client}>
                    {row.client || "—"}
                  </td>
                  <td className="truncate p-2" title={row.pm}>
                    {row.pm || "Unassigned"}
                  </td>
                  <td className="p-2">{row.kindLabel}</td>
                  {state === "due" ? (
                    <>
                      <td className="p-2">
                        {row.daysWaiting === null ? (
                          <span className="text-destructive">never sent</span>
                        ) : (
                          <span
                            className={
                              row.daysWaiting > 3 ? "text-destructive tabular-nums" : "tabular-nums"
                            }
                          >
                            {row.daysWaiting} day{row.daysWaiting === 1 ? "" : "s"}
                          </span>
                        )}
                      </td>
                      <td className="p-2 whitespace-nowrap text-muted-foreground">
                        {row.kind === "newsletter" ? formatDate(row.lastSent) : ""}
                      </td>
                    </>
                  ) : (
                    <td className="p-2 whitespace-nowrap">{formatDate(row.sentOn)}</td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </PhoneCards>
      {shown.length > LIMIT ? (
        <p className="text-xs text-muted-foreground">
          Showing the first {LIMIT}. Search to narrow the list.
        </p>
      ) : null}
    </div>
  );
}

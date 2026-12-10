"use client";

import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from "react";
import { TableBody } from "@/components/ui/table";
import { cellSortValue, sortRows, type SortDirection } from "@/lib/sort";

type Sorted = { column: number; direction: SortDirection; keys: string[] };

/** The cell of a row that sits under a column, counting the cells that span several. */
function cellAt(row: HTMLTableRowElement, column: number): HTMLTableCellElement | null {
  let at = 0;
  for (const cell of Array.from(row.cells)) {
    if (column >= at && column < at + cell.colSpan) return cell.colSpan > 1 ? null : cell;
    at += cell.colSpan;
  }
  return null;
}

/** The column a heading sits over. */
function columnOf(head: HTMLTableCellElement): number {
  let at = 0;
  for (const cell of Array.from((head.parentElement as HTMLTableRowElement).cells)) {
    if (cell === head) return at;
    at += cell.colSpan;
  }
  return at;
}

/** What a cell is worth: its `data-sort`, the box typed in it, or its text. */
function valueOf(cell: HTMLTableCellElement | null): string | number | null {
  if (!cell) return null;
  if (cell.dataset.sort !== undefined) return cellSortValue(cell.dataset.sort);
  const box = cell.querySelector<HTMLInputElement | HTMLSelectElement>(
    "input:not([type=checkbox]):not([type=hidden]), select",
  );
  if (box && !cell.textContent?.trim()) return cellSortValue(box.value);
  // the first line of the cell: a smaller line under it (a unit under the
  // case, "deadline" under a percentage) is left out of the comparison
  let main = "";
  for (const node of Array.from(cell.childNodes)) {
    if (node instanceof HTMLElement && /^(DIV|P)$/.test(node.tagName)) continue;
    main += node.textContent ?? "";
  }
  return cellSortValue(main.trim() ? main : cell.textContent);
}

/** The headings of the table that can be sorted by: the last heading row, one column each, with a name. */
function headings(table: HTMLTableElement): HTMLTableCellElement[] {
  const row = table.tHead?.rows[table.tHead.rows.length > 1 ? firstFullRow(table.tHead) : 0];
  if (!row) return [];
  return Array.from(row.cells).filter(
    (cell) => cell.colSpan === 1 && Boolean(cell.textContent?.trim()) && !cell.dataset.noSort,
  );
}

/** With several heading rows (a totals row under the names), the names are the first row of plain headings. */
function firstFullRow(head: HTMLTableSectionElement): number {
  const index = Array.from(head.rows).findIndex((row) =>
    Array.from(row.cells).some((cell) => cell.tagName === "TH" && cell.colSpan === 1),
  );
  return index < 0 ? 0 : index;
}

/**
 * The body of a list anyone can sort by any column: put it where the
 * TableBody was and every heading with a name becomes clickable (plan 049,
 * step 2). A first click sorts smallest / A first, a second flips it; blanks
 * stay at the bottom both ways (`@/lib/sort`).
 *
 * It reads what the cells show (amounts, percentages and dates are read as
 * such; a cell can give its own value with `data-sort`) and React puts the
 * rows in that order, so the rows keep working exactly as before. The order
 * is set when the heading is clicked: a row edited afterwards stays where it
 * is instead of jumping away. A row that spans the columns (a group title, a
 * "nothing here" line) is left under the sorted rows; a row given
 * `data-sort-fixed` (a total) stays on top.
 *
 * The rows must be direct children that pass their props on to the `<tr>`
 * (TableRow does). `plain` keeps a hand-styled `<tbody>`.
 */
export function SortBody({
  children,
  className,
  plain,
}: {
  children: React.ReactNode;
  className?: string;
  plain?: boolean;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const [sorted, setSorted] = useState<Sorted | null>(null);
  const rows = Children.toArray(children).filter(isValidElement) as React.ReactElement<
    Record<string, unknown>
  >[];

  // The headings are the table's own: they are marked and listened to here.
  useEffect(() => {
    const table = body.current?.closest("table");
    if (!table) return;
    const heads = headings(table);
    for (const head of heads) {
      head.dataset.sortable = "";
      head.tabIndex = 0;
      head.title = head.title || "Click to sort";
      const column = columnOf(head);
      if (sorted?.column === column) {
        head.setAttribute("aria-sort", sorted.direction === "asc" ? "ascending" : "descending");
      } else {
        head.removeAttribute("aria-sort");
      }
    }
    const sortBy = (head: HTMLTableCellElement) => {
      const column = columnOf(head);
      const direction: SortDirection =
        sorted?.column === column && sorted.direction === "asc" ? "desc" : "asc";
      const found = Array.from(
        body.current?.querySelectorAll<HTMLTableRowElement>(":scope > tr[data-sort-key]") ?? [],
      ).map((row) => ({
        // the row's place in the list as given says which row it is
        key: String(rows[Number(row.dataset.sortKey)]?.key),
        value: valueOf(cellAt(row, column)),
      }));
      const order = sortRows(found, (row) => row.value, direction);
      setSorted({ column, direction, keys: order.map((row) => row.key) });
    };
    const headOf = (event: Event): HTMLTableCellElement | null => {
      const target = event.target as HTMLElement;
      // a link, a tick box or a button in the heading keeps its own click
      if (target.closest("a, button, input, select, label")) return null;
      const head = target.closest<HTMLTableCellElement>("th[data-sortable]");
      return head && heads.includes(head) ? head : null;
    };
    const onClick = (event: Event) => {
      const head = headOf(event);
      if (head) sortBy(head);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const head = headOf(event);
      if (!head || event.target !== head) return;
      event.preventDefault();
      sortBy(head);
    };
    const section = table.tHead;
    section?.addEventListener("click", onClick);
    section?.addEventListener("keydown", onKey);
    return () => {
      section?.removeEventListener("click", onClick);
      section?.removeEventListener("keydown", onKey);
    };
  });

  let ordered = rows;
  if (sorted) {
    const byKey = new Map(rows.map((row) => [String(row.key), row]));
    const placed = sorted.keys.flatMap((key) => byKey.get(key) ?? []);
    const seen = new Set(placed);
    // rows that came since the click keep their place after the sorted ones
    ordered = [...placed, ...rows.filter((row) => !seen.has(row))];
    // a row marked `data-sort-fixed` (a total, a row being typed) stays on top
    const fixed = (row: (typeof rows)[number]) => row.props["data-sort-fixed"] !== undefined;
    ordered = [...ordered.filter(fixed), ...ordered.filter((row) => !fixed(row))];
  }
  // Each row carries its place in the list as given (a plain number: the same
  // on the server and in the browser, which a React key is not).
  const place = new Map(rows.map((row, index) => [row, index]));
  const marked = ordered.map((row) => cloneElement(row, { "data-sort-key": place.get(row) }));

  if (plain) {
    return (
      <tbody ref={body} className={className}>
        {marked}
      </tbody>
    );
  }
  return (
    <TableBody ref={body} className={className}>
      {marked}
    </TableBody>
  );
}

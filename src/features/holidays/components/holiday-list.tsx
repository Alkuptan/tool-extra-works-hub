"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { formatDate } from "@/lib/format";
import { addHoliday, removeHoliday } from "../actions";

type Row = { day: string; name: string | null };

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });

/** The holiday list. Admins add and remove dates; everyone else reads. */
export function HolidayList({ holidays, canEdit }: { holidays: Row[]; canEdit: boolean }) {
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  function add() {
    startTransition(async () => {
      const result = await addHoliday({ day, name });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${formatDate(day)} added.`);
      setDay("");
      setName("");
    });
  }

  function remove(target: string) {
    startTransition(async () => {
      const result = await removeHoliday({ day: target });
      if (!result.ok) toast.error(result.error);
      else toast.success(`${formatDate(target)} removed.`);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <Input
            type="date"
            aria-label="Holiday date"
            value={day}
            onChange={(event) => setDay(event.target.value)}
            className="w-44"
          />
          <Input
            aria-label="Holiday name"
            placeholder="Name (optional), e.g. Eid al-Adha"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-72"
          />
          <Button type="submit" disabled={isPending || !day}>
            Add holiday
          </Button>
        </form>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Day</TableHead>
            <TableHead>Name</TableHead>
            {canEdit ? <TableHead className="w-24" /> : null}
          </TableRow>
        </TableHeader>
        <SortBody>
          {holidays.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                No holidays listed.
              </TableCell>
            </TableRow>
          ) : (
            holidays.map((h) => (
              <TableRow key={h.day}>
                <TableCell className="whitespace-nowrap">{formatDate(h.day)}</TableCell>
                <TableCell>{weekday.format(new Date(`${h.day}T00:00:00Z`))}</TableCell>
                <TableCell>{h.name ?? "—"}</TableCell>
                {canEdit ? (
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => remove(h.day)}
                    >
                      Remove
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))
          )}
        </SortBody>
      </Table>
    </div>
  );
}

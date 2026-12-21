"use client";

import { PhoneCards } from "@/components/phone-cards";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortBody } from "@/components/sort-body";
import { NativeSelect } from "@/components/native-select";
import { createProjectManager, updateProjectManager } from "../actions";
import type { PmOverview } from "../queries"; // type-only: erased, safe from a client file

type Login = { id: string; full_name: string; email: string };

type FormState = {
  id: string | null;
  name: string;
  team: string;
  workEmail: string;
  isActive: boolean;
  profileId: string;
};

const EMPTY: FormState = {
  id: null,
  name: "",
  team: "",
  workEmail: "",
  isActive: true,
  profileId: "",
};

export function PmTable({
  pms,
  logins,
  teams,
}: {
  pms: PmOverview[];
  logins: Login[];
  /** Team names, from "Teams and email copies" above. */
  teams: string[];
}) {
  const [form, setForm] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();

  // A login can be linked to one PM only; offer the free ones plus this PM's own.
  const taken = new Set(pms.map((pm) => pm.profile_id).filter(Boolean));
  const loginChoices = logins.filter((l) => !taken.has(l.id) || l.id === form?.profileId);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    startTransition(async () => {
      const result = form.id
        ? await updateProjectManager({ ...form, id: form.id })
        : await createProjectManager(form);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setForm(null);
      toast.success(form.id ? "Project manager updated." : "Project manager added.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button onClick={() => setForm(EMPTY)}>Add project manager</Button>
      </div>
      <PhoneCards>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Team</TableHead>
              <TableHead>Login</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Open cases</TableHead>
              <TableHead className="text-right">All held</TableHead>
              <TableHead className="text-right">Handed over</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <SortBody>
            {pms.map((pm) => (
              <TableRow key={pm.id}>
                <TableCell>
                  <span className="font-medium">{pm.name}</span>
                  {pm.name_variants && pm.name_variants.length > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      also: {pm.name_variants.join(", ")}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell>{pm.team ?? "—"}</TableCell>
                <TableCell>
                  {pm.login_email ?? <span className="text-muted-foreground">no login</span>}
                </TableCell>
                <TableCell>
                  {pm.is_legacy ? (
                    <Badge variant="outline">Legacy</Badge>
                  ) : pm.is_active ? (
                    <Badge variant="secondary">Active</Badge>
                  ) : (
                    <Badge variant="outline">Former</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{pm.open_cases ?? 0}</TableCell>
                <TableCell className="text-right tabular-nums">{pm.held_cases ?? 0}</TableCell>
                <TableCell className="text-right tabular-nums">{pm.previous_cases ?? 0}</TableCell>
                <TableCell className="text-right">
                  {pm.is_legacy ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm({
                          id: pm.id,
                          name: pm.name ?? "",
                          team: pm.team ?? "",
                          workEmail: pm.work_email ?? "",
                          isActive: pm.is_active ?? true,
                          profileId: pm.profile_id ?? "",
                        })
                      }
                    >
                      Edit
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </SortBody>
        </Table>
      </PhoneCards>

      <Dialog open={form !== null} onOpenChange={(open) => (open ? null : setForm(null))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit project manager" : "Add project manager"}</DialogTitle>
            <DialogDescription>
              A PM sees their cases only when a login is linked here. Mark a PM who left as not
              active; their history stays.
            </DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="pm-name">Name</Label>
                <Input
                  id="pm-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  required
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="pm-team">Team</Label>
                <NativeSelect
                  id="pm-team"
                  value={form.team}
                  onChange={(event) => setForm({ ...form, team: event.target.value })}
                >
                  <option value="">No team</option>
                  {[...new Set([...teams, ...(form.team ? [form.team] : [])])].map((team) => (
                    <option key={team} value={team}>
                      {team}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="pm-email">Work email</Label>
                <Input
                  id="pm-email"
                  type="email"
                  value={form.workEmail}
                  onChange={(event) => setForm({ ...form, workEmail: event.target.value })}
                />
              </div>
              {form.id ? (
                <>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="pm-login">Login</Label>
                    <NativeSelect
                      id="pm-login"
                      value={form.profileId}
                      onChange={(event) => setForm({ ...form, profileId: event.target.value })}
                    >
                      <option value="">— no login —</option>
                      {loginChoices.map((login) => (
                        <option key={login.id} value={login.id}>
                          {login.full_name} ({login.email})
                        </option>
                      ))}
                    </NativeSelect>
                    <p className="text-xs text-muted-foreground">
                      Only users with the Project manager role are listed. Invite them on the Users
                      screen first.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.isActive}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, isActive: checked === true })
                      }
                    />
                    Active
                  </label>
                </>
              ) : null}
              <DialogFooter showCloseButton>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

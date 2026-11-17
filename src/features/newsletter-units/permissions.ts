/**
 * Who may do what with newsletters — the TypeScript half of the rules.
 *
 * Mirrors migration `0017_newsletters.sql` (can_read_nl_unit,
 * can_write_nl_unit, the editions / designs / mail policies) and the
 * newsletter rows of the role table in `docs/SPEC.md`. Tests:
 * `tests/unit/newsletter/units-permissions.test.ts`.
 *
 * "Mine" = the signed-in PM holds a current case on the unit. A PM only ever
 * gets their own units back from the database, so pages pass `mine: true` for
 * whatever a PM can load; actions re-check with `can_write_nl_unit`.
 */

import type { Profile } from "@/lib/supabase/dal";

type Actor = Pick<Profile, "role" | "is_active">;

export type UnitScope = { mine: boolean };

/** Admins and viewers see every unit; a PM only their own. */
export function canReadUnit(user: Actor, unit: UnitScope): boolean {
  if (!user.is_active) return false;
  if (user.role === "admin" || user.role === "member") return true;
  if (user.role === "project_manager") return unit.mine;
  return false;
}

/** Ticks, timeline, photos, texts, overrides: admins, and a PM on their own units. */
export function canWriteUnit(user: Actor, unit: UnitScope): boolean {
  if (!user.is_active) return false;
  if (user.role === "admin") return true;
  if (user.role === "project_manager") return unit.mine;
  return false;
}

/** Exporting reads; anyone who can see the unit may take a copy. */
export function canExportUnit(user: Actor, unit: UnitScope): boolean {
  return canReadUnit(user, unit);
}

/**
 * Marking a unit's newsletter as on hold, or taking the mark off: the same
 * people who may change the unit's newsletter (admins, a PM on their own
 * units; the database re-checks with can_write_nl_unit). Viewers cannot.
 * It changes nothing on the cases.
 */
export function canHoldUnit(user: Actor): boolean {
  return user.is_active && (user.role === "admin" || user.role === "project_manager");
}

/** Master designs, email wording, Cc rules, storage: admin only. */
export function canManageNewsletters(user: Pick<Profile, "role" | "is_active">): boolean {
  return user.is_active && user.role === "admin";
}

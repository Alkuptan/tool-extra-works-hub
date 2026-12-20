import type { Profile } from "@/lib/supabase/dal"; // type-only: safe to import anywhere

type Actor = Pick<Profile, "role" | "is_active">;

// Mirrors the role table in docs/SPEC.md. The database enforces the same rules
// (RLS + 0007_register_rules.sql); these helpers only decide what the UI offers.

export function isAdmin(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}

export function isProjectManager(user: Actor): boolean {
  return user.is_active && user.role === "project_manager";
}

/** Admins and viewers see every case; a PM sees only the cases they hold. */
export function seesAllCases(user: Actor): boolean {
  return user.is_active && (user.role === "admin" || user.role === "member");
}

/** Margin and dry cost are for admins only — not PMs, not viewers. */
export function canSeeMargin(user: Actor): boolean {
  return isAdmin(user);
}

/**
 * A PM records progress on a case they hold; an admin on any case. A legacy
 * case (an old, closed one kept for the record) is the admin's alone.
 */
export function canRecordPoc(user: Actor, holdsCase: boolean, legacy = false): boolean {
  return isAdmin(user) || (isProjectManager(user) && holdsCase && !legacy);
}

/**
 * Who may enter a figure lower than the last one: an admin, to anything; a
 * project manager, down to what the case started the month with (the database
 * holds that floor: `record_poc`, 0077).
 */
export function canLowerPoc(user: Actor): boolean {
  return isAdmin(user) || isProjectManager(user);
}

export function canEditCase(user: Actor, holdsCase: boolean, legacy = false): boolean {
  return isAdmin(user) || (isProjectManager(user) && holdsCase && !legacy);
}

/**
 * A PM puts their own case on hold, or takes it off, without the admin
 * (plan 038; database: pm_set_hold). A team leader holds their team's cases
 * too (plan 039: `holdsCase` covers them). Not a legacy case. The admin has their own direct form.
 */
export function canSetHold(user: Actor, holdsCase: boolean, legacy = false): boolean {
  return isProjectManager(user) && holdsCase && !legacy;
}

/** Tagging a case as legacy, or removing the tag, is for admins. */
export function canSetLegacy(user: Actor): boolean {
  return isAdmin(user);
}

/** Linking two cases as a sequence of works, or removing the link, is for admins. */
export function canSetSequence(user: Actor): boolean {
  return isAdmin(user);
}

/**
 * The admin assigns any case. A team leader assigns among their own team's
 * PMs: the team's cases, and the ones nobody holds in the team's zones
 * (plan 049; the database decides case by case: `assign_refusal`, 0054).
 */
export function canAssign(user: Actor, leadsTeam = false): boolean {
  return isAdmin(user) || (isProjectManager(user) && leadsTeam);
}

/** Adding a case by hand, like changing any of its fields, is for admins. */
export function canCreateCase(user: Actor): boolean {
  return isAdmin(user);
}

export function canImport(user: Actor): boolean {
  return isAdmin(user);
}

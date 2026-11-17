import type { Profile } from "@/lib/supabase/dal"; // type-only: safe to import anywhere

type Actor = Pick<Profile, "role" | "is_active">;

// Mirrors the role table in docs/SPEC.md ("Activity log"). The database says
// the same: `activity_log` and `revert_change` refuse anyone but an admin.

/** The activity log names who did what, across every case: admins only. */
export function canSeeActivity(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}

/** Putting an old value back is an admin's correction, with a note. */
export function canRevertChange(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}

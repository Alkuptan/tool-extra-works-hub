import type { Profile } from "@/lib/supabase/dal"; // type-only: safe to import anywhere

type Actor = Pick<Profile, "role" | "is_active">;

// Mirrors the role table in docs/SPEC.md ("Saved case figures"). The database
// says the same: `case_figures_state` / `case_figures_checks` are read by an
// admin only and `case_figures_work_out_again` refuses anyone else.

/** Asking for every case's saved figures to be worked out again: admins only. */
export function canWorkOutFigures(user: Actor): boolean {
  return user.is_active && user.role === "admin";
}

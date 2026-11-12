import { z } from "zod";

// Shared by the action (server validation) and the dialog (typing the form).
// Roles come from the app_role enum — extend both together, in a migration.
export const roleSchema = z.enum(["admin", "project_manager", "member"]);
export type AppRole = z.infer<typeof roleSchema>;

// "member" is the read-only role; the management team knows it as Viewer.
export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  project_manager: "Project manager",
  member: "Viewer",
};

export const inviteUserSchema = z.object({
  email: z.email("Enter a valid email address."),
  fullName: z.string().trim().min(1, "Name is required.").max(120),
  role: roleSchema,
});
export type InviteUserInput = z.infer<typeof inviteUserSchema>;

export const setUserRoleSchema = z.object({
  userId: z.guid(),
  role: roleSchema,
});
export type SetUserRoleInput = z.infer<typeof setUserRoleSchema>;

export const setUserActiveSchema = z.object({
  userId: z.guid(),
  isActive: z.boolean(),
});
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;

/** A fresh one-time sign-in link for an existing user (set a new password). */
export const signInLinkSchema = z.object({ userId: z.guid() });
export type SignInLinkInput = z.infer<typeof signInLinkSchema>;

import { redirect } from "next/navigation";
import { requireSessionPage } from "@/lib/supabase/dal";

// Route groups don't affect URLs, so (app)/page.tsx serves "/". Each role has
// its own first screen: a PM lands on their own cases, everyone else on the
// register.
export default async function HomePage() {
  const user = await requireSessionPage();
  redirect(user.role === "project_manager" ? "/my-cases" : "/cases");
}

import { redirect } from "next/navigation";
import { requireSessionPage } from "@/lib/supabase/dal";

// Route groups don't affect URLs, so (app)/page.tsx serves "/". Everyone
// lands on the cases list: a PM's is their own (plan 039).
export default async function HomePage() {
  await requireSessionPage();
  redirect("/cases");
}

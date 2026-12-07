import { redirect } from "next/navigation";

/**
 * My cases is now the one cases list (plan 039): old links and bookmarks
 * land there, keeping what was searched.
 */
export default async function MyCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const text = (Array.isArray(q) ? q[0] : q)?.trim();
  redirect(text ? `/cases?q=${encodeURIComponent(text)}` : "/cases");
}

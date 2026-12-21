import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { GUIDES, type Guide } from "@/features/help/guides";

const ROLE_NAMES: Record<Guide["role"], string> = {
  project_manager: "Project manager",
  admin: "Admin",
  member: "Viewer",
};

type SearchParams = Record<string, string | string[] | undefined>;

/** A short guide for the signed-in person's role. An admin can read all three. */
export default async function HelpPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireSessionPage();
  const own = (user.role in GUIDES ? user.role : "member") as Guide["role"];
  const raw = (await searchParams).role;
  const asked = (Array.isArray(raw) ? raw[0] : raw) as Guide["role"] | undefined;
  const role = user.role === "admin" && asked && asked in GUIDES ? asked : own;
  const guide = GUIDES[role];

  return (
    <div className="space-y-5 pb-10">
      <PageHeader title="Help" description={guide.intro} />
      {user.role === "admin" ? (
        <div className="slide-row flex flex-wrap gap-2" role="group" aria-label="Guide for">
          {(Object.keys(GUIDES) as Guide["role"][]).map((key) => (
            <Link
              key={key}
              href={key === own ? "/help" : `/help?role=${key}`}
              aria-current={key === role ? "true" : undefined}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm",
                key === role ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50",
              )}
            >
              {ROLE_NAMES[key]}&apos;s guide
            </Link>
          ))}
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {guide.sections.map((section) => (
          <Card key={section.title}>
            <CardHeader>
              <CardTitle>{section.title}</CardTitle>
              {section.where ? (
                <CardDescription>
                  In the menu:{" "}
                  <Link href={section.where.href} className="underline underline-offset-4">
                    {section.where.label}
                  </Link>
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent>
              <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

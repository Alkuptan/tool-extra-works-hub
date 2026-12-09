/**
 * The Design screen: the three master designs.
 *
 * Admin only, because one change here moves every newsletter in the programme. A
 * single unit's design is changed on that unit's own page instead.
 */

import { LoadProblem, isNextSignal } from "@/components/load-problem";
import { newsletterToday } from "@/lib/newsletter/dates";
import Link from "@/components/link";
import { requireRolePage } from "@/lib/supabase/dal";
import {
  getTemplateOverrides,
  pickPreviewUnitIds,
  unitsWithOwnDesign,
} from "@/features/newsletter-design/queries";
import { MasterDesignEditor } from "@/features/newsletter-design/components/master-design-editor";
import { getUnit, latestEdition } from "@/features/newsletter-units/queries";
import { unitToNewsletterView } from "@/features/newsletters/to-view";
import type { TemplateKind } from "@/lib/newsletter/theme";
import type { NewsletterView } from "@/lib/newsletter/view-model";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Design" };

export default async function DesignPage() {
  await requireRolePage("admin");

  const loaded = await Promise.all([
    getTemplateOverrides(),
    latestEdition(),
    unitsWithOwnDesign(),
    pickPreviewUnitIds(),
  ]).catch((error: unknown) => ({ error }));
  if ("error" in loaded) {
    if (isNextSignal(loaded.error)) throw loaded.error;
    return <LoadProblem what="The newsletter designs" error={loaded.error} />;
  }
  const [overridesByKind, edition, ownDesign, preview] = loaded;

  const footerLabel = edition?.footer_label ?? "Bi-Weekly Newsletter";
  const footerDate = newsletterToday();

  /** Build a preview from a real unit, so the design is judged against real data. */
  async function previewFor(unitId: string | null): Promise<NewsletterView | undefined> {
    if (!unitId) return undefined;
    const unit = await getUnit(unitId);
    if (!unit) return undefined;
    return unitToNewsletterView(unit, {
      footerLabel,
      footerDate,
      photoUrl: (photo) => `/photo/${photo.id}`,
    });
  }

  // The three previews are read together, and a preview that cannot be read
  // leaves its design without one rather than failing the page.
  const previews = await Promise.all(
    [preview.timeline, preview.photos, preview.before_delivery].map((unitId) =>
      previewFor(unitId).catch(() => undefined),
    ),
  );
  const previewByKind: Partial<Record<TemplateKind, NewsletterView>> = {
    timeline: previews[0],
    photos: previews[1],
    before_delivery: previews[2],
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Design</h1>
        <p className="text-muted-foreground text-sm">
          Change a master and every newsletter of that layout follows. To change one unit only, open
          that unit and edit its design there.
        </p>
      </div>

      <MasterDesignEditor overridesByKind={overridesByKind} previewByKind={previewByKind} canEdit />

      <Card>
        <CardHeader>
          <CardTitle>Units with their own design</CardTitle>
        </CardHeader>
        <CardContent>
          {ownDesign.length === 0 ? (
            <p className="text-muted-foreground text-sm">None — every unit follows its master.</p>
          ) : (
            <>
              <p className="text-muted-foreground mb-2 text-sm">
                These differ from their master. Open one to see or undo its changes.
              </p>
              <ul className="flex flex-wrap gap-2">
                {ownDesign.map((unit) => (
                  <li key={unit.id}>
                    <Link
                      href={`/newsletters/units/${unit.id}`}
                      className="border-input hover:border-primary/50 inline-block rounded-md border px-2 py-1 text-sm"
                    >
                      {unit.displayName}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

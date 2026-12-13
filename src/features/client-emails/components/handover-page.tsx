"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NewsletterCanvas } from "@/features/newsletters/components/newsletter-canvas";
import { resolveTheme, type ThemeOverrides } from "@/lib/newsletter/theme";
import { HANDOVER_MAX_PHOTOS, handoverPageView, type HandoverPageCase } from "../handover-page";

export type PagePhoto = { url: string; description: string };

/** Marks the wrapper the email reads the drawn page from. */
export const HANDOVER_PAGE_ATTR = "data-handover-page";

/**
 * The handover page on the Client emails tab. It starts with the photos chosen
 * on the unit's newsletter; the PM can put photos from their computer in their
 * place (those stay in the browser, nothing is uploaded) and go back again.
 */
export function HandoverPage({
  unit,
  clientLine,
  pmName,
  cases,
  completion,
  design,
  photos,
  newsletterPhotos,
  onPhotos,
  note,
  onNote,
}: {
  unit: string;
  clientLine: string;
  pmName: string;
  cases: HandoverPageCase[];
  completion: string;
  design: ThemeOverrides | null;
  photos: PagePhoto[];
  /** The photos chosen on the unit's newsletter, to go back to. */
  newsletterPhotos: PagePhoto[];
  onPhotos: (photos: PagePhoto[]) => void;
  note: string;
  onNote: (note: string) => void;
}) {
  const theme = useMemo(() => resolveTheme(design), [design]);
  const view = handoverPageView({
    unit,
    clientLine,
    pmName,
    cases,
    completion,
    photos,
    notes: note.split("\n"),
  });

  async function choose(files: FileList | null) {
    if (!files || files.length === 0) return;
    // shrunk in the browser, as the newsletter's photos are, so the email stays light
    const { shrinkPhoto } = await import("@/lib/newsletter/shrink-photo");
    const picked: PagePhoto[] = [];
    for (const file of Array.from(files).slice(0, HANDOVER_MAX_PHOTOS)) {
      const { file: small } = await shrinkPhoto(file);
      picked.push({ url: URL.createObjectURL(small), description: file.name });
    }
    replace(picked);
  }

  /** Put other photos on the page; the ones picked from the computer are let go. */
  function replace(next: PagePhoto[]) {
    for (const old of photos) if (old.url.startsWith("blob:")) URL.revokeObjectURL(old.url);
    onPhotos(next);
  }

  const fromNewsletter =
    photos.length > 0 && photos.every((photo) => !photo.url.startsWith("blob:"));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="handover-photos">
          Change the photos (up to {HANDOVER_MAX_PHOTOS}, from your computer)
        </Label>
        <Input
          id="handover-photos"
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void choose(e.target.files)}
          className="max-w-md"
        />
        <p className="text-xs text-muted-foreground">
          {photos.length === 0
            ? "The unit's newsletter has no photos chosen. The page goes into the email once at least one photo is chosen here."
            : fromNewsletter
              ? `The page shows the ${photos.length} photo${photos.length === 1 ? "" : "s"} chosen on the unit's newsletter. Choose files to use others.`
              : `${photos.length} photo${photos.length === 1 ? "" : "s"} from your computer on the page. Choose again to replace them.`}
        </p>
        {!fromNewsletter && newsletterPhotos.length > 0 ? (
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => replace(newsletterPhotos)}
            >
              Use the newsletter&apos;s photos
            </Button>
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="handover-note">Notes on the page (optional, one per line)</Label>
        <Textarea
          id="handover-note"
          rows={2}
          value={note}
          onChange={(e) => onNote(e.target.value)}
          className="max-w-md"
        />
      </div>
      <div className="overflow-x-auto rounded-md border" {...{ [HANDOVER_PAGE_ATTR]: "" }}>
        <NewsletterCanvas view={view} theme={theme} scale={0.5} />
      </div>
    </div>
  );
}

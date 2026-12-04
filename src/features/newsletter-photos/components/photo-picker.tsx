"use client";

/**
 * Choose which of a unit's photos go on the newsletter, and in what order.
 *
 * Files are uploaded straight from here to Storage, so several multi-megabyte
 * photos never pass through the server. The rows are then registered by a server
 * action, which is what governs them.
 *
 * Ticks and order are remembered per unit, so next cycle only the newly-arrived
 * photos need a decision.
 */

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { FolderBrowser } from "./folder-browser";
import {
  deleteUnitPhoto,
  deleteUnitPhotos,
  registerUnitPhotos,
  reorderUnitPhotos,
  setPhotoSelected,
} from "../actions";

const BUCKET = "unit-photos";
/**
 * The ceiling on what we will even try to open. Everything under it is shrunk
 * automatically (see shrink-photo.ts), so this is a guard against a video or a
 * RAW file being dropped in, not a size the owner has to think about.
 */
const MAX_FILE_BYTES = 60 * 1024 * 1024;

export interface PickablePhoto {
  id: string;
  /** Same-origin URL — see src/app/photo/[id]/route.ts. */
  url: string;
  description: string;
  isSelected: boolean;
}

export function PhotoPicker({
  unitId,
  unitCode,
  displayName,
  photos,
  /** How many the current layout can show: 2 with a schedule, up to 6 without. */
  maxSlots,
  canEdit,
}: {
  unitId: string;
  /** Used to find this unit's folder on disk. */
  unitCode: string;
  displayName: string;
  photos: PickablePhoto[];
  maxSlots: number;
  canEdit: boolean;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");
  const [pending, startTransition] = useTransition();

  const selected = photos.filter((photo) => photo.isSelected);
  const overflow = Math.max(0, selected.length - maxSlots);

  async function upload(files: FileList | File[]) {
    // Picking a whole folder brings everything in it, so keep only the images —
    // a site folder routinely holds spreadsheets and PDFs too.
    const chosen = [...files].filter((file) => file.type.startsWith("image/"));
    const skipped = [...files].length - chosen.length;
    if (chosen.length === 0) {
      toast.error("No images in that selection.");
      return;
    }
    if (skipped > 0) {
      toast.info(
        `Skipping ${skipped} file${skipped === 1 ? "" : "s"} that ${skipped === 1 ? "is" : "are"} not a photo.`,
      );
    }

    const tooBig = chosen.find((file) => file.size > MAX_FILE_BYTES);
    if (tooBig) {
      toast.error(`${tooBig.name} is far too large to be a photo — please check that file.`);
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const { shrinkPhoto, formatBytes } = await import("@/lib/newsletter/shrink-photo");
      const stored: { storagePath: string; description: string; takenAt: string | null }[] = [];
      let before = 0;
      let after = 0;

      for (const [index, original] of chosen.entries()) {
        setProgress(`Preparing ${index + 1} of ${chosen.length}…`);
        // Shrunk before it leaves the laptop: a camera original is ten to twenty
        // times bigger than anything the page can show.
        const shrunk = await shrinkPhoto(original);
        const file = shrunk.file;
        before += shrunk.originalBytes;
        after += shrunk.finalBytes;

        setProgress(`Uploading ${index + 1} of ${chosen.length}…`);
        // Keep the original name for recognisability but make the key unique, so
        // uploading the same filename twice does not overwrite the first.
        const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, "-");
        const path = `${unitId}/${crypto.randomUUID()}-${safeName}`;

        const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
          contentType: file.type || "image/jpeg",
          upsert: false,
        });
        if (error) throw new Error(`${file.name}: ${error.message}`);

        stored.push({
          storagePath: path,
          description: "",
          // The file's own timestamp is the best guess at when it was taken.
          takenAt: original.lastModified ? new Date(original.lastModified).toISOString() : null,
        });
      }

      const saved = before - after;

      setProgress("Saving…");
      const result = await registerUnitPhotos({ unitId, photos: stored });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `${result.data.added} photo${result.data.added === 1 ? "" : "s"} added${
          saved > 0 ? `, shrunk from ${formatBytes(before)} to ${formatBytes(after)}` : ""
        }. Tick the ones to use.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Those photos could not be uploaded.");
    } finally {
      setUploading(false);
      setProgress("");
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function toggle(photo: PickablePhoto, next: boolean) {
    startTransition(async () => {
      const result = await setPhotoSelected({ photoId: photo.id, selected: next });
      if (!result.ok) toast.error(result.error);
    });
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;
    const order = photos.map((photo) => photo.id);
    [order[index], order[target]] = [order[target], order[index]];
    startTransition(async () => {
      const result = await reorderUnitPhotos({ unitId, photoIds: order });
      if (!result.ok) toast.error(result.error);
    });
  }

  // Removing many at once: tick "Remove" on the ones to go (or take all the
  // unticked ones), then one press removes them together.
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  // "Remove several" is a mode of its own, so the tiles stay uncluttered.
  const [selecting, setSelecting] = useState(false);
  const markedHere = photos.filter((photo) => marked.has(photo.id));
  const unused = photos.filter((photo) => !photo.isSelected);

  function mark(photo: PickablePhoto, on: boolean) {
    setConfirming(false);
    setMarked((current) => {
      const next = new Set(current);
      if (on) next.add(photo.id);
      else next.delete(photo.id);
      return next;
    });
  }

  function removeMarked() {
    const ids = markedHere.map((photo) => photo.id);
    if (ids.length === 0) return;
    startTransition(async () => {
      const result = await deleteUnitPhotos({ unitId, photoIds: ids });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const n = result.data.removed;
      toast.success(`${n} photo${n === 1 ? "" : "s"} removed.`);
      setMarked(new Set());
      setConfirming(false);
      setSelecting(false);
      router.refresh();
    });
  }

  function remove(photo: PickablePhoto) {
    startTransition(async () => {
      const result = await deleteUnitPhoto({ photoId: photo.id });
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {selected.length} of {maxSlots} slot{maxSlots === 1 ? "" : "s"} used
        </span>
        {canEdit && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = event.target.files;
                if (files && files.length > 0) void upload(files);
              }}
            />
            {/* Opens Windows Explorer: for photos that are not in the unit's
                site photos folder, or when there is no folder. */}
            <Button
              size="sm"
              className="ml-auto"
              disabled={uploading || pending}
              onClick={() => fileInput.current?.click()}
            >
              <Upload className="mr-1 h-3.5 w-3.5" />
              {uploading ? progress || "Uploading…" : "Add photos"}
            </Button>
          </>
        )}
      </div>

      {overflow > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          This layout shows {maxSlots} photo{maxSlots === 1 ? "" : "s"}, so the last {overflow}{" "}
          ticked {overflow === 1 ? "one" : "ones"} will not appear. Untick {overflow} or reorder the
          ones you want first.
        </p>
      )}

      {canEdit && (
        <FolderBrowser
          unitId={unitId}
          unitCode={unitCode}
          displayName={displayName}
          canEdit={canEdit}
          // The list above is server-rendered, so it has to be told to refetch.
          onUploaded={() => router.refresh()}
        />
      )}

      {canEdit && photos.length > 1 && !selecting ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={pending}
            onClick={() => setSelecting(true)}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            Remove several…
          </Button>
        </div>
      ) : null}

      {canEdit && selecting ? (
        <div className="space-y-2 rounded border border-dashed p-2 text-xs">
          <p className="text-muted-foreground">
            Click the photos to remove, or mark a group. {markedHere.length} marked.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {unused.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={pending}
                onClick={() => {
                  setConfirming(false);
                  setMarked(new Set(unused.map((photo) => photo.id)));
                }}
              >
                Mark the {unused.length} not in use
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                setMarked(new Set(photos.map((photo) => photo.id)));
              }}
            >
              Mark all
            </Button>
            {markedHere.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                disabled={pending}
                onClick={() => {
                  setMarked(new Set());
                  setConfirming(false);
                }}
              >
                Clear marks
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {markedHere.length > 0 ? (
              confirming ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={pending}
                  onClick={removeMarked}
                >
                  {pending ? "Removing…" : `Yes, remove ${markedHere.length} for good`}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={pending}
                  onClick={() => setConfirming(true)}
                >
                  Remove {markedHere.length} marked
                </Button>
              )
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={pending}
              onClick={() => {
                setSelecting(false);
                setMarked(new Set());
                setConfirming(false);
              }}
            >
              Done
            </Button>
          </div>
        </div>
      ) : null}

      {photos.length === 0 ? (
        <p className="text-muted-foreground text-xs">No photos yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {photos.map((photo, index) => {
            // Which slot this photo lands in, counting only ticked ones.
            const slot = photo.isSelected
              ? photos.filter((p, i) => p.isSelected && i <= index).length
              : null;
            const willShow = slot !== null && slot <= maxSlots;
            const isMarked = marked.has(photo.id);

            return (
              <li
                key={photo.id}
                className={`min-w-0 overflow-hidden rounded border ${
                  isMarked
                    ? "border-destructive ring-destructive/40 ring-2"
                    : photo.isSelected && !willShow
                      ? "border-amber-400"
                      : ""
                }`}
              >
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- served by
                      our own route handler at a size we control; next/image would
                      add an optimizer hop for no benefit. */}
                  <img
                    src={photo.url}
                    alt={photo.description || "Site photo"}
                    className={`aspect-[4/3] w-full object-cover ${isMarked ? "opacity-60" : ""}`}
                  />
                  {photo.isSelected && (
                    <span
                      className={`absolute top-1 left-1 rounded px-1.5 py-0.5 text-[11px] leading-none font-semibold ${
                        willShow ? "bg-primary text-primary-foreground" : "bg-amber-500 text-white"
                      }`}
                    >
                      {willShow ? slot : "extra"}
                    </span>
                  )}
                  {selecting ? (
                    // In "remove several" the whole picture is the switch.
                    <button
                      type="button"
                      aria-pressed={isMarked}
                      aria-label="Mark this photo to remove"
                      disabled={pending}
                      onClick={() => mark(photo, !isMarked)}
                      className="absolute inset-0 flex items-start justify-end p-1"
                    >
                      <span
                        className={`flex size-5 items-center justify-center rounded border ${
                          isMarked
                            ? "border-destructive bg-destructive text-white"
                            : "border-input bg-background/90"
                        }`}
                      >
                        {isMarked ? <Trash2 className="size-3" /> : null}
                      </span>
                    </button>
                  ) : canEdit ? (
                    <button
                      type="button"
                      aria-label="Remove photo"
                      title="Remove this photo"
                      disabled={pending}
                      onClick={() => remove(photo)}
                      className="bg-background/90 hover:bg-destructive absolute top-1 right-1 flex size-6 items-center justify-center rounded border hover:text-white disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  ) : null}
                </div>

                {/* One tidy row under the picture: use it, and where it sits. */}
                <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                  <label className="flex min-w-0 cursor-pointer items-center gap-1.5 text-xs">
                    <Checkbox
                      checked={photo.isSelected}
                      disabled={!canEdit || pending || selecting}
                      onCheckedChange={(checked) => toggle(photo, checked === true)}
                      aria-label={`Use this photo on the newsletter`}
                    />
                    <span className="truncate">Use</span>
                  </label>
                  {canEdit && !selecting ? (
                    <span className="flex shrink-0">
                      <button
                        type="button"
                        aria-label="Move earlier"
                        title="Move earlier"
                        disabled={pending || index === 0}
                        onClick={() => move(index, -1)}
                        className="hover:bg-muted flex size-6 items-center justify-center rounded disabled:opacity-30"
                      >
                        <ArrowLeft className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move later"
                        title="Move later"
                        disabled={pending || index === photos.length - 1}
                        onClick={() => move(index, 1)}
                        className="hover:bg-muted flex size-6 items-center justify-center rounded disabled:opacity-30"
                      >
                        <ArrowRight className="size-3.5" />
                      </button>
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

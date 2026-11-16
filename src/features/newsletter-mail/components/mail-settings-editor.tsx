"use client";

/**
 * The covering email everyone shares, and who gets copied.
 *
 * Two separate things on one screen because they are always set up together:
 * the wording (with the placeholders the tool fills per unit), and the CC rules —
 * a standing list for every unit, plus one rule per project manager for their own
 * units.
 *
 * Admin-only to change. A viewer or a project manager sees the same screen
 * read-only, because knowing who is copied matters even if you cannot edit it.
 */

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MAIL_PLACEHOLDERS,
  fillTemplate,
  subjectThreadingRisks,
  unknownPlaceholders,
} from "@/lib/newsletter/mail";
import { saveMailSettings } from "../actions";
import { saveMailSettingsSchema } from "../schema";
import type { MailSettings } from "../queries";

/** An example unit, so the preview shows a sentence rather than placeholders. */
const EXAMPLE = {
  clientLine: "Mr. Gasser El Sayed Ibrahim",
  greetingLine: "Mr. Gasser",
  unitName: "Ancient Hill 56",
  editionDate: new Date(2026, 5, 14),
  pmName: "Nouran Amer",
};

export function MailSettingsEditor({
  settings,
  canEdit,
}: {
  settings: MailSettings;
  canEdit: boolean;
}) {
  const [subject, setSubject] = useState(settings.subjectTemplate);
  const [body, setBody] = useState(settings.bodyTemplate);
  const [imageWidth, setImageWidth] = useState(String(settings.imageWidthPx));
  const [signature, setSignature] = useState(settings.signature);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const unknown = [...new Set([...unknownPlaceholders(subject), ...unknownPlaceholders(body)])];
  // Why this subject will not hold a thread together, if it will not.
  const threadRisks = subjectThreadingRisks(subject);
  // Shown at half scale: the preview box is narrower than a real reading pane.
  const previewWidth = Math.max(80, (Number(imageWidth) || 500) / 2);

  function saveWording() {
    setProblem(null);
    const payload = {
      subjectTemplate: subject,
      bodyTemplate: body,
      imageWidthPx: Number(imageWidth),
      signature,
    };
    const check = saveMailSettingsSchema.safeParse(payload);
    if (!check.success) {
      setProblem(check.error.issues[0]?.message ?? "Something is not right.");
      return;
    }
    startTransition(async () => {
      const result = await saveMailSettings(payload);
      if (!result.ok) {
        setProblem(result.error);
        toast.error(result.error);
        return;
      }
      toast.success("Saved. Every unit's email uses this wording now.");
    });
  }

  return (
    <div className="space-y-8">
      {problem && <p className="text-destructive text-sm">{problem}</p>}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">The wording</h2>
          <p className="text-muted-foreground text-xs">
            The tool fills these in per unit:{" "}
            {MAIL_PLACEHOLDERS.map((p) => `${p.token} — ${p.describes}`).join(" · ")}
          </p>
        </div>

        <div className="space-y-1">
          <Label htmlFor="mail-subject" className="text-xs">
            Subject
          </Label>
          <Input
            id="mail-subject"
            value={subject}
            disabled={!canEdit || pending}
            onChange={(event) => setSubject(event.target.value)}
            className="h-8"
          />
          {/*
            Outlook decides what belongs to a conversation from the subject, so a
            subject that changes between cycles quietly starts a new thread every
            time — and the "send in thread" macro, which looks for the last email
            with this subject, then finds nothing and opens a new message. The
            symptom appears in Outlook weeks later and looks nothing like a
            setting on this screen, so it is said here.
          */}
          {threadRisks.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              This subject will not keep each unit&apos;s newsletters in one email thread:{" "}
              {threadRisks.map((risk) => `${risk.token} ${risk.because}`).join("; ")}. Move it into
              the message below to keep the thread.
            </p>
          )}
        </div>

        <div className="space-y-1">
          <Label htmlFor="mail-body" className="text-xs">
            Message
          </Label>
          <Textarea
            id="mail-body"
            value={body}
            rows={10}
            disabled={!canEdit || pending}
            onChange={(event) => setBody(event.target.value)}
            className="text-sm"
          />
        </div>

        {unknown.length > 0 && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {unknown.join(", ")} {unknown.length === 1 ? "is not something" : "are not things"} the
            tool fills in, so {unknown.length === 1 ? "it" : "they"} will be sent exactly as
            written. Did you mean one of the placeholders above?
          </p>
        )}

        <div className="space-y-1">
          <p className="text-xs font-medium">How it reads for a real unit</p>
          <div className="bg-muted space-y-2 rounded-md p-3 text-xs">
            <p className="font-medium">{fillTemplate(subject, EXAMPLE)}</p>
            {/*
              Split on the marker so the preview shows the picture's PLACE
              rather than the word "{newsletter}", which is what a client would
              otherwise be shown.
            */}
            {fillTemplate(body, EXAMPLE)
              .split("{newsletter}")
              .map((chunk, index) => (
                <div key={index}>
                  {index > 0 && (
                    <div
                      className="text-muted-foreground mb-2 flex items-center justify-center rounded border border-dashed"
                      style={{ width: previewWidth, maxWidth: "100%", height: previewWidth / 3 }}
                    >
                      the newsletter, {imageWidth}px wide
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{chunk.trim()}</p>
                </div>
              ))}
            {!body.includes("{newsletter}") && (
              <div
                className="text-muted-foreground flex items-center justify-center rounded border border-dashed"
                style={{ width: previewWidth, maxWidth: "100%", height: previewWidth / 3 }}
              >
                the newsletter, {imageWidth}px wide — at the end
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="mail-image-width" className="text-xs">
            How wide the newsletter is in the email
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="mail-image-width"
              type="number"
              min={200}
              max={1400}
              step={50}
              value={imageWidth}
              disabled={!canEdit || pending}
              onChange={(event) => setImageWidth(event.target.value)}
              className="h-8 w-28"
            />
            <span className="text-muted-foreground text-xs">pixels wide</span>
          </div>
          <p className="text-muted-foreground text-xs">
            500 is about half a normal reading pane. It is a maximum, so a narrow window shrinks it
            further rather than cutting it off. Only affects the picture in the email — the attached
            PDF and the JPG are always full size.
          </p>
        </div>

        <div className="space-y-1">
          <Label htmlFor="mail-signature" className="text-xs">
            Your sign-off
          </Label>
          <Textarea
            id="mail-signature"
            value={signature}
            rows={5}
            placeholder={"Best regards,\nYour name\nYour job title\nEl Gouna"}
            disabled={!canEdit || pending}
            onChange={(event) => setSignature(event.target.value)}
            className="text-sm"
          />
          <p className="text-muted-foreground text-xs">
            Outlook signs a message it writes itself, but not one it opens from a file — so a
            prepared draft arrives without your signature unless it is here. Plain text, with your
            line breaks kept. Leave it empty and add the signature in Outlook instead.
          </p>
        </div>

        {canEdit && (
          <Button size="sm" onClick={saveWording} disabled={pending}>
            {pending ? "Saving…" : "Save the wording"}
          </Button>
        )}
      </section>

      <section className="space-y-1 border-t pt-6">
        <h2 className="text-sm font-semibold">Who is copied</h2>
        <p className="text-muted-foreground text-sm">
          The same people as on every email the tool prepares: the leader of the PM&apos;s team, and
          the list copied on everything. An admin sets both on the Project managers page.
        </p>
      </section>
    </div>
  );
}

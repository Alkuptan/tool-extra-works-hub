"use client";

import Link from "@/components/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/format";
import { CLIENT_TITLES, splitSheetTitle } from "@/lib/newsletter/clients";
import type { ThemeOverrides } from "@/lib/newsletter/theme";
import { markEmailSent, setClientEmail, undoEmailSent } from "../actions";
import {
  buildEml,
  bytesBase64,
  dlpEnd,
  emailDate,
  renderBody,
  renderSubject,
  type EmailFields,
} from "../render";
import { HANDOVER_PAGE_ATTR, HandoverPage, type PagePhoto } from "./handover-page";

/** The handover page's width in the email when the newsletter's setting is not at hand. */
const HANDOVER_PICTURE_PX = 1000;

export type PanelCase = {
  id: string;
  caseRef: string;
  unit: string;
  clientName: string;
  clientEmail: string;
  quotation: string;
  scope: string;
  pmName: string;
  /** For the handover page: total with VAT in LE, and the day the works started. */
  amountEgp: number;
  start: string | null;
};
export type PanelTemplate = { subject: string; body: string; cc: string };
export type PanelSent = {
  id: string;
  kind: string;
  sentOn: string;
  by: string | null;
  undone: boolean;
  completion: string | null;
  dlpEnd: string | null;
  caseCount: number;
};

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "message/rfc822" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeName(s: string) {
  return s.replace(/[^\w.-]+/g, "_").slice(0, 80);
}

/**
 * Welcome and handover emails on the case page. The email is built here in
 * the browser and opened in the user's Outlook; "Mark as sent" records it.
 */
export function EmailPanel({
  c,
  today,
  canAct,
  isAdmin,
  welcome,
  handover,
  templates,
  defaultKeyPoints,
  surveyLink,
  companions,
  notYet = [],
  sent,
  pageDesign,
  pageWidthPx = HANDOVER_PICTURE_PX,
  newsletterPhotos = [],
}: {
  c: PanelCase;
  today: string;
  canAct: boolean;
  isAdmin: boolean;
  welcome: { state: "due" | "sent" | "none"; days: number | null };
  handover: { state: "due" | "sent" | "none"; days: number | null; reachedOn: string | null };
  templates: { welcome?: PanelTemplate; handover?: PanelTemplate };
  defaultKeyPoints: string[];
  surveyLink: string;
  companions: PanelCase[];
  /** The unit's other running quotations, not at 100% yet: shown so the PM knows they can follow. */
  notYet?: { id: string; label: string; progress: string }[];
  sent: PanelSent[];
  /** The newsletter's photo design, sent only while a handover email is due. */
  pageDesign?: ThemeOverrides | null;
  /** How wide the page is drawn in the email: the newsletter's own setting. */
  pageWidthPx?: number;
  /** The photos chosen on the unit's newsletter: what the handover page starts with. */
  newsletterPhotos?: PagePhoto[];
}) {
  const [to, setTo] = useState(c.clientEmail);
  // what the email writes after "Dear": a title to pick and the name, both
  // editable; a title already written in front of the name is lifted out
  const [greeting] = useState(() => splitSheetTitle(c.clientName.trim()));
  const [title, setTitle] = useState<string>(greeting.sheetTitle ?? "");
  const [greetName, setGreetName] = useState(greeting.name);
  const [shown, setShown] = useState<Record<string, boolean>>({ welcome: true, handover: true });
  const [keyPoints, setKeyPoints] = useState(defaultKeyPoints.join("\n"));
  const [completion, setCompletion] = useState(handover.reachedOn ?? today);
  const [withCases, setWithCases] = useState<string[]>([]);
  const [file, setFile] = useState<{ path: string; name: string; type: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sentOn, setSentOn] = useState(today);
  // the handover page: off until asked for, so the case page draws nothing extra
  const [withPage, setWithPage] = useState(false);
  const [pagePhotos, setPagePhotos] = useState<PagePhoto[]>(newsletterPhotos);
  const [pageNote, setPageNote] = useState("");
  const [isPending, startTransition] = useTransition();

  const included = [c, ...companions.filter((x) => withCases.includes(x.id))];

  function fields(kind: "welcome" | "handover"): EmailFields {
    const list = kind === "handover" ? included : [c];
    return {
      client_name: [title, greetName.trim()].filter(Boolean).join(" "),
      unit: c.unit,
      quotation: list.map((x) => x.quotation).join(", "),
      scope: list.map((x) => x.scope).join(" + "),
      pm_name: c.pmName,
      key_points: keyPoints.split("\n"),
      completion_date: emailDate(completion),
      dlp_end: completion ? emailDate(dlpEnd(completion)) : "",
      survey_link: surveyLink,
    };
  }

  async function prepare(kind: "welcome" | "handover", mode: "outlook" | "copy") {
    const template = templates[kind];
    if (!template) return;
    const f = fields(kind);
    const subject = renderSubject(template.subject, f);
    const body = renderBody(template.body, f);
    if (mode === "copy") {
      await navigator.clipboard.writeText(`${subject}\n\n${body.text}`);
      toast.success("Subject and text copied.");
      return;
    }
    let attachment: { name: string; type: string; base64: string } | undefined;
    if (kind === "handover" && file) {
      const { data, error } = await createClient()
        .storage.from("handover-files")
        .download(file.path);
      if (error || !data) {
        toast.error("The handover file could not be read back. Upload it again.");
        return;
      }
      attachment = {
        name: file.name,
        type: file.type,
        base64: bytesBase64(new Uint8Array(await data.arrayBuffer())),
      };
    }
    // the handover page: in the body as a picture and attached as a PDF
    let picture: { name: string; base64: string; widthPx: number } | undefined;
    const attachments: { name: string; type: string; base64: string }[] = [];
    if (kind === "handover" && withPage && pagePhotos.length > 0) {
      const page = document.querySelector<HTMLElement>(
        `[${HANDOVER_PAGE_ATTR}] [data-newsletter-canvas]`,
      );
      if (!page) {
        toast.error("The handover page is not on the screen. Tick it again.");
        return;
      }
      try {
        const { pageForEmail } = await import("@/lib/newsletter/raster");
        const drawn = await pageForEmail(page, pageWidthPx);
        const base = `${safeName(c.unit) || "Unit"} Work Handover`;
        picture = { name: `${base}.jpg`, base64: drawn.jpegBase64, widthPx: pageWidthPx };
        attachments.push({ name: `${base}.pdf`, type: "application/pdf", base64: drawn.pdfBase64 });
      } catch {
        toast.error("The handover page could not be drawn. Try again, or untick it.");
        return;
      }
    }
    download(
      `${safeName(subject) || "email"}.eml`,
      buildEml({
        to,
        cc: template.cc,
        subject,
        html: body.html,
        text: body.text,
        attachment,
        attachments,
        picture,
      }),
    );
    toast.success("Draft downloaded. Open it to send from your Outlook.");
  }

  async function upload(chosen: File) {
    if (chosen.size > 25 * 1024 * 1024) {
      toast.error("The file is over 25 MB.");
      return;
    }
    setUploading(true);
    const path = `${c.id}/${Date.now()}-${safeName(chosen.name)}`;
    const { error } = await createClient()
      .storage.from("handover-files")
      .upload(path, chosen, { contentType: chosen.type || undefined });
    setUploading(false);
    if (error) {
      toast.error("The file could not be uploaded.");
      return;
    }
    setFile({ path, name: chosen.name, type: chosen.type });
    toast.success(`${chosen.name} attached.`);
  }

  function saveEmail() {
    startTransition(async () => {
      const result = await setClientEmail({ caseId: c.id, emails: to });
      if (!result.ok) toast.error(result.error);
      else {
        // as the database keeps it, so the box and the saved value agree
        setTo(
          to
            .split(/[;,\n]/)
            .map((e) => e.trim())
            .filter(Boolean)
            .join("; "),
        );
        toast.success(
          result.data.cases > 1
            ? `Client email saved for the unit (${result.data.cases} cases).`
            : "Client email saved.",
        );
      }
    });
  }

  function mark(kind: "welcome" | "handover") {
    startTransition(async () => {
      const result = await markEmailSent({
        kind,
        caseIds: kind === "handover" ? included.map((x) => x.id) : [c.id],
        sentTo: to,
        keyPoints: kind === "welcome" ? keyPoints.split("\n") : undefined,
        completion: kind === "handover" ? completion : undefined,
        attachmentPath: kind === "handover" ? file?.path : undefined,
        sentOn,
      });
      if (!result.ok) toast.error(result.error);
      else
        toast.success(kind === "handover" ? "Marked sent. The case is Completed." : "Marked sent.");
    });
  }

  function undo(id: string) {
    const note = window.prompt("Why undo this 'sent'?");
    if (!note) return;
    startTransition(async () => {
      const result = await undoEmailSent({ id, note });
      if (!result.ok) toast.error(result.error);
      else toast.success("Undone.");
    });
  }

  const stateBadge = (s: { state: string; days: number | null }) =>
    s.state === "sent" ? (
      <Badge variant="secondary">Sent</Badge>
    ) : s.state === "due" ? (
      <Badge variant={s.days !== null && s.days > 3 ? "destructive" : "default"}>
        Due{s.days !== null ? ` · ${s.days} day${s.days === 1 ? "" : "s"}` : ""}
      </Badge>
    ) : (
      <Badge variant="outline">Not due</Badge>
    );

  // the email as it will be written, to read before opening Outlook
  const preview = (kind: "welcome" | "handover") => {
    const template = templates[kind];
    if (!template) return null;
    const f = fields(kind);
    return (
      <div
        className="flex flex-col gap-2 rounded-md border bg-muted/30 p-3 text-sm"
        data-email-text={kind}
      >
        <p className="text-xs text-muted-foreground">
          To: {to.trim() || "no client email yet"}
          {template.cc.trim() ? ` · Cc: ${template.cc}` : ""}
        </p>
        <p className="font-medium">{renderSubject(template.subject, f)}</p>
        <div
          className="[&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
          // built by renderBody, which escapes every value it writes
          dangerouslySetInnerHTML={{ __html: renderBody(template.body, f).html }}
        />
      </div>
    );
  };

  const actions = (kind: "welcome" | "handover") => (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="px-0 text-muted-foreground hover:bg-transparent"
          aria-expanded={shown[kind] === true}
          onClick={() => setShown({ ...shown, [kind]: !shown[kind] })}
        >
          {shown[kind] ? "Hide the email text" : "Show the email text"}
        </Button>
      </div>
      {shown[kind] ? preview(kind) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void prepare(kind, "outlook")} disabled={!to}>
          Open in Outlook
        </Button>
        <Button size="sm" variant="outline" onClick={() => void prepare(kind, "copy")}>
          Copy text
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Outlook does not add your signature to a downloaded draft: click Insert → Signature before
        sending.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${kind}-sent-on`} className="text-xs text-muted-foreground">
            Sent on
          </Label>
          <Input
            id={`${kind}-sent-on`}
            type="date"
            value={sentOn}
            max={today}
            onChange={(e) => setSentOn(e.target.value)}
            className="w-40"
          />
        </div>
        <Button size="sm" variant="secondary" disabled={isPending} onClick={() => mark(kind)}>
          Mark as sent
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email-to">Client email (To)</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="email-to"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="client@example.com"
            className="max-w-md"
            disabled={!canAct}
          />
          {canAct && to.trim() && to.trim() !== c.clientEmail.trim() ? (
            <Button size="sm" variant="secondary" disabled={isPending} onClick={saveEmail}>
              Save for this client
            </Button>
          ) : null}
        </div>
        {canAct ? (
          <p className="text-xs text-muted-foreground">
            Several addresses: separate them with a semicolon. Saved once, the client&apos;s email
            is used on every case of the unit and on its newsletter.
          </p>
        ) : null}
      </div>

      {canAct ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="greet-name">The email greets (after &quot;Dear&quot;)</Label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Title before the name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-9 w-24 rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="">No title</option>
              {CLIENT_TITLES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Input
              id="greet-name"
              value={greetName}
              onChange={(e) => setGreetName(e.target.value)}
              placeholder="Client name"
              className="max-w-md"
            />
          </div>
        </div>
      ) : null}

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">Welcome email</h3>
          {stateBadge(welcome)}
        </div>
        {canAct && welcome.state !== "sent" ? (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="key-points">
                Key points for this quotation (one per line; start from the defaults)
              </Label>
              <Textarea
                id="key-points"
                rows={5}
                value={keyPoints}
                onChange={(e) => setKeyPoints(e.target.value)}
              />
            </div>
            {actions("welcome")}
          </>
        ) : null}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">Work handover confirmation</h3>
          {stateBadge(handover)}
        </div>
        {handover.state === "none" ? (
          <p className="text-sm text-muted-foreground">Offered once the case reaches 100%.</p>
        ) : null}
        {canAct && handover.state === "due" ? (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor="completion">Completion date</Label>
                <Input
                  id="completion"
                  type="date"
                  value={completion}
                  max={today}
                  onChange={(e) => setCompletion(e.target.value)}
                  className="w-40"
                />
              </div>
              <p className="pb-2 text-sm text-muted-foreground">
                DLP until {completion ? formatDate(dlpEnd(completion)) : "—"}
              </p>
            </div>
            {companions.length > 0 ? (
              <div className="flex flex-col gap-2 rounded-lg border p-3" data-handover-together>
                <p className="text-sm font-medium">
                  Hand over several quotations of this unit in one email
                </p>
                <p className="text-sm text-muted-foreground">
                  Tick the other quotations of {c.unit || "this unit"} that are at 100%: the email,
                  the handover page and Mark as sent then cover them all.
                  {companions.length > 1 ? (
                    <>
                      {" "}
                      <button
                        type="button"
                        className="underline underline-offset-4"
                        onClick={() =>
                          setWithCases(
                            withCases.length === companions.length
                              ? []
                              : companions.map((x) => x.id),
                          )
                        }
                      >
                        {withCases.length === companions.length ? "Untick all" : "Tick all"}
                      </button>
                    </>
                  ) : null}
                </p>
                {companions.map((x) => (
                  <label key={x.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={withCases.includes(x.id)}
                      onCheckedChange={(on) =>
                        setWithCases(
                          on === true
                            ? [...withCases, x.id]
                            : withCases.filter((id) => id !== x.id),
                        )
                      }
                    />
                    {x.caseRef} · {x.quotation} · {x.scope}
                  </label>
                ))}
              </div>
            ) : null}
            {notYet.length > 0 ? (
              <p className="text-sm text-muted-foreground" data-handover-not-yet>
                {notYet.length === 1 ? "Another quotation" : "Other quotations"} of this unit{" "}
                {notYet.length === 1 ? "is" : "are"} still running:{" "}
                {notYet.map((x, index) => (
                  <span key={x.id}>
                    {index > 0 ? ", " : ""}
                    <Link href={`/cases/${x.id}`} className="underline underline-offset-4">
                      {x.label}
                    </Link>{" "}
                    ({x.progress})
                  </span>
                ))}
                . To hand {notYet.length === 1 ? "it" : "them"} over in this same email, bring{" "}
                {notYet.length === 1 ? "it" : "them"} to 100% first;{" "}
                {notYet.length === 1 ? "it" : "they"} will then show here to tick.
              </p>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="handover-file">Handover file (PDF or ZIP of the final photos)</Label>
              <Input
                id="handover-file"
                type="file"
                accept=".pdf,.zip,application/pdf,application/zip"
                disabled={uploading}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) void upload(chosen);
                }}
                className="max-w-md"
              />
              {file ? <p className="text-xs text-muted-foreground">Attached: {file.name}</p> : null}
            </div>
            <div className="flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={withPage} onCheckedChange={(on) => setWithPage(on === true)} />
                Add a handover page: one page with the final photos, like the newsletter
              </label>
              {withPage ? (
                <HandoverPage
                  unit={c.unit}
                  clientLine={[title, greetName.trim()].filter(Boolean).join(" ")}
                  pmName={c.pmName}
                  // a case with no quotation number is named by its reference
                  cases={included.map((x) => ({ ...x, quotation: x.quotation || x.caseRef }))}
                  completion={completion || today}
                  design={pageDesign ?? null}
                  photos={pagePhotos}
                  newsletterPhotos={newsletterPhotos}
                  onPhotos={setPagePhotos}
                  note={pageNote}
                  onNote={setPageNote}
                />
              ) : null}
            </div>
            {actions("handover")}
          </>
        ) : null}
      </section>

      {sent.length > 0 ? (
        <div className="flex flex-col gap-1 text-sm">
          {sent.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-2">
              <span className={s.undone ? "text-muted-foreground line-through" : undefined}>
                {s.kind === "welcome" ? "Welcome" : "Handover"} sent {formatDate(s.sentOn)}
                {s.by ? ` · marked by ${s.by}` : ""}
                {s.kind === "handover" && s.completion
                  ? ` · completed ${formatDate(s.completion)}, DLP until ${formatDate(s.dlpEnd)}`
                  : ""}
                {s.caseCount > 1 ? ` · ${s.caseCount} cases` : ""}
              </span>
              {isAdmin && !s.undone ? (
                <Button size="sm" variant="ghost" disabled={isPending} onClick={() => undo(s.id)}>
                  Undo
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

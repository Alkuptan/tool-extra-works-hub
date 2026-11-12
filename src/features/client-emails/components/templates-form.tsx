"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveKeyPoints, saveTemplate, setSurveyLink } from "../actions";

type Template = { kind: string; subject: string; body: string; cc: string };

const FIELDS =
  "{{client_name}} {{unit}} {{quotation}} {{scope}} {{pm_name}} {{key_points}} {{completion_date}} {{dlp_end}} {{survey_link}}";

/** One email's subject, CC list and body. */
export function TemplateForm({ template, title }: { template: Template; title: string }) {
  const [subject, setSubject] = useState(template.subject);
  const [cc, setCc] = useState(template.cc);
  const [body, setBody] = useState(template.body);
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${template.kind}-subject`}>Subject</Label>
        <Input
          id={`${template.kind}-subject`}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${template.kind}-cc`}>CC (addresses separated by ;)</Label>
        <Input id={`${template.kind}-cc`} value={cc} onChange={(e) => setCc(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${template.kind}-body`}>Body</Label>
        <Textarea
          id={`${template.kind}-body`}
          rows={16}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="font-mono text-xs"
        />
        <p className="text-xs text-muted-foreground">
          Blank line = new paragraph. **text** = bold. Fields: {FIELDS}. The PM&apos;s own Outlook
          signature is added in Outlook.
        </p>
      </div>
      <div>
        <Button
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await saveTemplate({ kind: template.kind, subject, body, cc });
              if (!result.ok) toast.error(result.error);
              else toast.success(`${title} saved.`);
            })
          }
        >
          Save
        </Button>
      </div>
    </div>
  );
}

/** The survey link put in the handover email. */
export function SurveyLinkForm({ link }: { link: string }) {
  const [value, setValue] = useState(link);
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <Label htmlFor="survey-link">Survey link</Label>
        <Input
          id="survey-link"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-[32rem] max-w-full"
        />
      </div>
      <Button
        variant="outline"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await setSurveyLink({ link: value });
            if (!result.ok) toast.error(result.error);
            else toast.success("Survey link saved.");
          })
        }
      >
        Save
      </Button>
    </div>
  );
}

/** Default welcome key points for one scope ('*' = any scope). */
export function KeyPointsForm({ scope, points }: { scope: string; points: string[] }) {
  const [name, setName] = useState(scope);
  const [text, setText] = useState(points.join("\n"));
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Input
        aria-label="Scope"
        value={name}
        onChange={(e) => setName(e.target.value)}
        disabled={scope !== ""}
        placeholder="Scope, e.g. Swimming Pool"
        className="max-w-xs"
      />
      <Textarea
        aria-label="Key points, one per line"
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div>
        <Button
          size="sm"
          variant="outline"
          disabled={isPending || !name.trim()}
          onClick={() =>
            startTransition(async () => {
              const result = await saveKeyPoints({
                scope: name.trim(),
                points: text
                  .split("\n")
                  .map((p) => p.trim())
                  .filter(Boolean),
              });
              if (!result.ok) toast.error(result.error);
              else toast.success("Key points saved.");
            })
          }
        >
          Save
        </Button>
      </div>
    </div>
  );
}

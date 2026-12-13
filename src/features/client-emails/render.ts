// Turns a template into the email, and the email into an Outlook draft (.eml).
// Pure, so it runs in the browser and in unit tests alike.
//
// Template syntax: blank lines separate paragraphs; single line breaks stay;
// **bold**; {{field}} placeholders; {{key_points}} becomes a bullet list;
// {{survey_link}} becomes a link.

export type EmailFields = Record<string, string | string[] | undefined>;

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(line: string, fields: EmailFields): string {
  let out = escape(line).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  out = out.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = fields[key];
    if (key === "survey_link" && typeof value === "string" && value) {
      return `<a href="${escape(value)}">Project Management Works Survey</a>`;
    }
    return escape(Array.isArray(value) ? value.join(", ") : (value ?? ""));
  });
  return out;
}

/** The subject: placeholders filled, no markup. */
export function renderSubject(template: string, fields: EmailFields): string {
  return template
    .replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const value = fields[key];
      return Array.isArray(value) ? value.join(", ") : (value ?? "");
    })
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The body as HTML (for the draft) and as plain text (for "Copy"). */
export function renderBody(template: string, fields: EmailFields): { html: string; text: string } {
  const paragraphs = template.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const html: string[] = [];
  const text: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.trim() === "{{key_points}}") {
      const points = (Array.isArray(fields.key_points) ? fields.key_points : []).filter((p) =>
        p.trim(),
      );
      html.push(`<ul>${points.map((p) => `<li>${escape(p.trim())}</li>`).join("")}</ul>`);
      text.push(points.map((p) => `• ${p.trim()}`).join("\n"));
      continue;
    }
    html.push(
      `<p>${paragraph
        .split("\n")
        .map((l) => inline(l, fields))
        .join("<br>")}</p>`,
    );
    text.push(
      paragraph.replace(/\*\*/g, "").replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
        const value = fields[key];
        return Array.isArray(value) ? value.join(", ") : (value ?? "");
      }),
    );
  }
  return {
    html: `<div style="font-family: Calibri, Arial, sans-serif; font-size: 11pt">${html.join("\n")}</div>`,
    text: text.join("\n\n"),
  };
}

// ---------------------------------------------------------------- .eml

function utf8Base64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  return bytesBase64(bytes);
}

export function bytesBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const wrap = (b64: string) => b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
const header = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${utf8Base64(s)}?=`);

/**
 * An unsent message: Outlook opens it as a new email ready to send from the
 * user's own mailbox ("X-Unsent: 1"). No From line, so Outlook uses theirs.
 */
export function buildEml(email: {
  to: string;
  cc: string;
  subject: string;
  html: string;
  text: string;
  attachment?: { name: string; type: string; base64: string };
  /** More files to attach, after `attachment`. */
  attachments?: { name: string; type: string; base64: string }[];
  /** A JPEG shown in the body, under the text (the handover page). */
  picture?: { name: string; base64: string; widthPx: number };
}): string {
  const mixed = "mixed_" + Math.random().toString(36).slice(2);
  const alt = "alt_" + Math.random().toString(36).slice(2);
  const related = "rel_" + Math.random().toString(36).slice(2);
  const cid = "handover-page";
  // Outlook draws a picture at its own pixel size whatever the style says, so
  // the width goes on the tag itself.
  const html = email.picture
    ? `${email.html}<p><img src="cid:${cid}" alt="${email.picture.name}" width="${email.picture.widthPx}" style="width:${email.picture.widthPx}px;max-width:100%;height:auto"></p>`
    : email.html;
  const files = [...(email.attachment ? [email.attachment] : []), ...(email.attachments ?? [])];
  const lines = [
    "X-Unsent: 1",
    `To: ${email.to}`,
    ...(email.cc.trim() ? [`Cc: ${email.cc}`] : []),
    `Subject: ${header(email.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    // with a picture: text and picture travel together, so it shows in the body
    ...(email.picture
      ? [`Content-Type: multipart/related; boundary="${related}"`, "", `--${related}`]
      : []),
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    "",
    `--${alt}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(utf8Base64(email.text)),
    `--${alt}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap(utf8Base64(`<html><body>${html}</body></html>`)),
    `--${alt}--`,
  ];
  if (email.picture) {
    lines.push(
      `--${related}`,
      `Content-Type: image/jpeg; name="${header(email.picture.name)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${cid}>`,
      `Content-Disposition: inline; filename="${header(email.picture.name)}"`,
      "",
      wrap(email.picture.base64),
      `--${related}--`,
    );
  }
  for (const file of files) {
    lines.push(
      `--${mixed}`,
      `Content-Type: ${file.type || "application/octet-stream"}; name="${header(file.name)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${header(file.name)}"`,
      "",
      wrap(file.base64),
    );
  }
  lines.push(`--${mixed}--`, "");
  return lines.join("\r\n");
}

/** dd-mm-yyyy, as the owner's emails write dates. */
export function emailDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}-${m}-${y}`;
}

/** Completion + 12 months (the defects liability period). */
export function dlpEnd(completionIso: string): string {
  const [y, m, d] = completionIso.split("-").map(Number);
  // 29 February + 12 months is 28 February, as the database works it out
  const lastDay = new Date(Date.UTC(y! + 1, m!, 0)).getUTCDate();
  const end = new Date(Date.UTC(y! + 1, m! - 1, Math.min(d!, lastDay)));
  return end.toISOString().slice(0, 10);
}

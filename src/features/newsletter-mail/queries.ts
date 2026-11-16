import "server-only";

/**
 * Reads for the covering email: its wording.
 *
 * RLS lets anyone signed in read both — composing a message on a unit page needs
 * them — while only an admin may change them (migration 0015).
 */

import { createClient } from "@/lib/supabase/server";
import { DEFAULT_IMAGE_WIDTH_PX } from "@/lib/newsletter/eml";

export interface MailSettings {
  subjectTemplate: string;
  bodyTemplate: string;
  /** Caps the newsletter picture's width in the email body, in pixels. */
  imageWidthPx: number;
  /**
   * Appended to the prepared message.
   *
   * Outlook signs a message it composes, not one it opens from a file, so a
   * prepared draft arrives unsigned unless the signature travels with it.
   */
  signature: string;
}

/**
 * The wording. Who is copied is decided for every email in one place
 * (features/teams).
 *
 * Migration 0015 inserts the single row, so the fallback below is belt and braces
 * rather than a real path — but a missing row must not stop a unit page rendering.
 */
export async function getMailSettings(): Promise<MailSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mail_settings")
    .select("subject_template, body_template, image_width_px, signature_html")
    .maybeSingle();
  if (error) throw error;

  return {
    subjectTemplate: data?.subject_template ?? "{unit} Newsletter",
    bodyTemplate:
      data?.body_template ??
      "Dear {client},\n\nKindly find attached the latest newsletter as of {date}.",
    imageWidthPx: data?.image_width_px ?? DEFAULT_IMAGE_WIDTH_PX,
    signature: data?.signature_html ?? "",
  };
}

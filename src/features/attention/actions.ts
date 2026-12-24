"use server";

import { pickAllows, readPick } from "@/lib/picks";
import { requireUser } from "@/lib/supabase/dal";
import { ValidationError, fromError, toResult, type Result } from "@/lib/errors";
import { listNewsletterStatus } from "@/features/newsletter-units/status";
import { dueNewslettersSchema } from "./schema";
import type { DueNewsletterRow } from "./components/due-tables";

/**
 * The units whose newsletter is due, longest waiting first (plan 061). A
 * read: Due actions asks for it once it is on screen, so the screen itself is
 * drawn without working out every unit's newsletter (half of its processing
 * on the free hosting plan). RLS decides which units the caller gets, as on
 * the Emails screen; nothing is changed.
 */
export async function dueNewsletters(input: unknown): Promise<Result<DueNewsletterRow[]>> {
  try {
    await requireUser();
    const parsed = dueNewslettersSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues, parsed.error.issues[0]?.message);
    }
    const pm = readPick(parsed.data.pm);
    const due = await listNewsletterStatus("due");
    return toResult(
      due
        .filter((n) => pickAllows(pm, n.pm ? [n.pm] : []))
        .sort((a, b) => (b.daysWaiting ?? 100000) - (a.daysWaiting ?? 100000))
        .map((n) => ({
          id: n.unitId,
          unitCode: n.unitCode,
          clientName: n.clientName,
          pm: n.pm,
          sentOn: n.sentOn,
          dueOn: n.dueOn,
          daysWaiting: n.daysWaiting,
        })),
    );
  } catch (err) {
    return fromError(err);
  }
}

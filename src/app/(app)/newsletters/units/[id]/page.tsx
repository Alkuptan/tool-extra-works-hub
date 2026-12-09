/**
 * One unit: the newsletter as it will be sent, plus the controls that change it.
 *
 * Guard → query → authorize → render. The page decides what CAN be shown; the
 * actions re-check with the same helpers, and RLS backstops both.
 */

import { LoadProblem, isNextSignal } from "@/components/load-problem";
import { newsletterToday } from "@/lib/newsletter/dates";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { requireSessionPage } from "@/lib/supabase/dal";
import { canWriteUnit } from "@/features/newsletter-units/permissions";
import {
  canWriteUnitNow,
  getUnit,
  latestEdition,
  unitSentDates,
  unitSentThisCycle,
} from "@/features/newsletter-units/queries";
import { QuotationTickList } from "@/features/newsletter-units/components/quotation-tick-list";
import { PocEditor } from "@/features/newsletter-units/components/poc-editor";
import { UnitDetailsForm } from "@/features/newsletter-units/components/unit-details-form";
import { ClientEditor } from "@/features/newsletter-units/components/client-editor";
import { UnitClientDialog } from "@/features/units/components/unit-client-dialog";
import { getUnitClientByCode } from "@/features/units/queries";
import { UnitMailPanel } from "@/features/newsletter-mail/components/unit-mail-panel";
import { getMailSettings } from "@/features/newsletter-mail/queries";
import { ccFor } from "@/features/teams/cc";
import { getCcContext } from "@/features/teams/queries";
import { prepareMail } from "@/lib/newsletter/mail";
import { greetingLine } from "@/lib/newsletter/clients";
import { sendHistoryFrom } from "@/lib/newsletter/outlook";
import { stageForUnit } from "@/lib/newsletter/stage";
import { areaOfConcernBullets } from "@/lib/newsletter/area-of-concern";
import type { Stage } from "@/lib/newsletter/types";
import { GanttEditor } from "@/features/newsletter-gantt/components/gantt-editor";
import {
  listReusableSchedules,
  listScheduleTemplates,
  type ReusableSchedule,
} from "@/features/newsletter-gantt/queries";
import { PhotoPicker } from "@/features/newsletter-photos/components/photo-picker";
import {
  PHOTO_SLOTS_WITHOUT_SCHEDULE,
  PHOTO_SLOTS_WITH_SCHEDULE,
} from "@/features/newsletter-photos/schema";
import { NewsletterExport } from "@/features/newsletters/components/newsletter-export";
import { unitToNewsletterView } from "@/features/newsletters/to-view";
import {
  hasOwnDesign,
  resolveTheme,
  templateKindFor,
  type ThemeOverrides,
} from "@/lib/newsletter/theme";
import { getTemplateOverrides } from "@/features/newsletter-design/queries";
import { UnitDesignEditor } from "@/features/newsletter-design/components/unit-design-editor";
import { tidyZone } from "@/lib/newsletter/display-name";
import { unitNeighbours, type UnitListFilters } from "@/features/newsletter-units/list";
import { UnitNav } from "@/features/newsletter-units/components/unit-nav";
import { SchedulePlanPicker } from "@/features/newsletter-units/components/schedule-plan-picker";
import { formatDate } from "@/lib/format";
import { HoldBox } from "@/features/newsletter-units/components/hold-box";
import { PhotoSplitPicker } from "@/features/newsletter-units/components/photo-split-picker";
import { PaneJump, PaneSection } from "@/features/newsletter-units/components/pane-section";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Unit" };

export default async function UnitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** Carried over from the list, so Next / Previous walks the same run. */
  searchParams: Promise<UnitListFilters>;
}) {
  const { id } = await params;
  const filters = await searchParams;
  const user = await requireSessionPage();

  // RLS already hides other people's units, so a missing row here means either
  // "gone" or "not yours" — both are a 404 to the person looking.
  const first = await getUnit(id).then(
    (found) => ({ found }),
    (error: unknown) => ({ error }),
  );
  if ("error" in first) {
    if (isNextSignal(first.error)) throw first.error;
    return <LoadProblem what="This unit's newsletter" error={first.error} />;
  }
  const unit = first.found;
  if (!unit) notFound();

  // Everything else is asked for together: each wait is a trip to the
  // database (plan 037). Only people who can edit get the schedules to copy.
  // A team leader reads a team mate's unit (0044) without changing it: for a
  // PM the database says whether this one is their own.
  const canEdit = canWriteUnit(user, {
    mine: user.role !== "project_manager" || (await canWriteUnitNow(id)),
  });
  const scopes = unit.quotations.filter((q) => q.include_in_newsletter).map((q) => q.scope_of_work);
  const loaded = await Promise.all([
    // "Sent this cycle" needs the edition's id, so it follows it. Skipped when
    // no cycle is open: then there is nothing to have been sent in.
    latestEdition().then(async (edition) => ({
      edition,
      sentThisCycle: edition ? await unitSentThisCycle(id, edition.id) : false,
    })),
    getTemplateOverrides(),
    unitNeighbours(id, filters),
    getMailSettings(),
    getCcContext(),
    unitSentDates(id),
    // The admin adds the client's email from here too: it is kept on the unit.
    user.role === "admin" ? getUnitClientByCode(unit.unit_code) : Promise.resolve(null),
    canEdit ? listScheduleTemplates() : Promise.resolve([]),
    // Schedules on OTHER units doing the same kind of work, so one built for
    // "Unit Extension" can be copied here and re-dated.
    canEdit ? listReusableSchedules(scopes, unit.id) : Promise.resolve([]),
  ]).catch((error: unknown) => ({ error }));
  if ("error" in loaded) {
    if (isNextSignal(loaded.error)) throw loaded.error;
    return <LoadProblem what="This unit's newsletter" error={loaded.error} />;
  }
  const [
    { edition, sentThisCycle },
    templates,
    neighbours,
    mailSettings,
    ccContext,
    sentDates,
    unitClient,
    scheduleTemplates,
    reusable,
  ] = loaded;
  // One CC rule for every email: the PM's team leader + the list copied on
  // everything, and the PM when someone else (the admin) prepares it.
  const copies = ccFor(unit.assigned_pm, ccContext, user.email);
  const reusableByScope = new Map<string, ReusableSchedule[]>();
  for (const candidate of reusable) {
    const key = candidate.scopeOfWork.trim().toLocaleLowerCase();
    const bucket = reusableByScope.get(key);
    if (bucket) bucket.push(candidate);
    else reusableByScope.set(key, [candidate]);
  }

  const unitDesign = (unit.design_overrides as ThemeOverrides | null) ?? {};

  const view = unitToNewsletterView(unit, {
    footerLabel: edition?.footer_label ?? "Bi-Weekly Newsletter",
    footerDate: newsletterToday(),
    // Served from THIS origin, because both exporters read the pixels and a
    // browser will not let a canvas read a cross-origin image (DECISIONS 0007).
    photoUrl: (photo) => `/photo/${photo.id}`,
  });

  /*
    The covering email, composed from the same facts the page shows — the client
    line the newsletter prints, the edition date in its footer. Nothing is sent;
    this is text and addresses for a person to copy into Outlook.
  */
  const mail = prepareMail(
    { ...mailSettings, alwaysCc: ccContext.mainCc },
    {
      clientEmails: unit.client_emails,
      pmName: unit.assigned_pm,
      clientLine: view.clientName,
      // "Mr. Gasser" for the greeting, where the page prints the full name.
      greetingLine: greetingLine(unit.client_name, {
        titles: (unit.client_titles as Record<string, string> | null) ?? {},
        shown: unit.client_shown,
      }),
      unitName: unit.display_name,
      editionDate: newsletterToday(),
    },
    // the "rule" for this unit's PM: the PM (when someone else prepares the
    // email) and their team leader(s); nothing to copy = no rule
    !unit.assigned_pm || (copies.leaderMissing && copies.pms.length === 0)
      ? []
      : [{ pmName: unit.assigned_pm, ccEmails: [...copies.pms, ...copies.leaders] }],
  );

  // Quotations whose case is on hold on its own page.
  const casesOnHold = unit.quotations
    .filter((q) => q.project_status.trim().toLowerCase() === "hold")
    .map((q) => String(q.quote_number ?? q.case_ref ?? ""))
    .filter(Boolean);

  // Only ticked quotations get a schedule editor: an untitled bar chart for a
  // quotation that is not on the newsletter is just noise.
  const ticked = unit.quotations
    .filter((q) => q.include_in_newsletter)
    .slice()
    .sort((a, b) => a.quote_number.localeCompare(b.quote_number));

  // Which master applies, then the design this newsletter actually uses.
  const templateKind = templateKindFor({
    hasSchedule: view.ganttRows.length > 0,
    delivery: unit.delivery,
  });
  const theme = resolveTheme(templates[templateKind], unitDesign);

  const quotations = unit.quotations
    .slice()
    .sort((a, b) => a.quote_number.localeCompare(b.quote_number))
    .map((quotation) => ({
      id: quotation.id,
      quoteNumber: quotation.quote_number,
      scopeOfWork: quotation.scope_of_work,
      invoiceValue: Number(quotation.invoice_value),
      progressPercent: Math.round(Number(quotation.progress) * 100),
      projectStatus: quotation.project_status,
      include: quotation.include_in_newsletter,
      // Never seen by a human yet: it arrived in an upload and has no schedule.
      isNew: quotation.gantt_schedules === null && !quotation.include_in_newsletter,
      missingFromSheet: false,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-xs">
            <Link href="/newsletters/units" className="hover:underline">
              Units
            </Link>{" "}
            / {unit.unit_code}
          </p>
          <h1 className="text-2xl font-semibold">{unit.display_name}</h1>
          <p className="text-muted-foreground text-sm">
            {unit.client_name ?? "No client name yet"} · {tidyZone(unit.zone) || "no zone"} ·{" "}
            {unit.assigned_pm ?? "no PM"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!canEdit && <span className="text-muted-foreground text-xs">Read-only for you</span>}
          {neighbours && <UnitNav {...neighbours} listHref={listHref(filters)} />}
        </div>
      </div>

      {/*
        Two panes, each with its own scroll on a wide screen: working down the
        controls on the left never moves the newsletter on the right.
      */}
      <div className="grid gap-6 xl:h-[calc(100dvh-16rem)] xl:grid-cols-[23rem_1fr] xl:grid-rows-[minmax(0,1fr)]">
        {/* Sections that fold away, a row of quick jumps kept in sight, and
            nothing wider than the pane: it only ever scrolls up and down. */}
        <aside className="min-w-0 space-y-2 overflow-x-hidden pb-10 xl:min-h-0 xl:overflow-y-auto xl:pr-2">
          <PaneJump
            sections={[
              { id: "nl-layout", label: "Layout" },
              { id: "nl-details", label: "Details" },
              { id: "nl-clients", label: "Clients" },
              { id: "nl-quotations", label: "Quotations" },
              { id: "nl-progress", label: "Progress" },
              { id: "nl-hold", label: "Hold" },
              ...(canEdit ? [{ id: "nl-schedules", label: "Schedules" }] : []),
              { id: "nl-photos", label: "Photos" },
            ]}
          />
          <PaneSection
            id="nl-layout"
            title="Layout"
            hint={
              unit.schedule_plan === "photos_only"
                ? "Photos only"
                : unit.schedule_plan === "timeline" || view.ganttRows.length > 0
                  ? "With a timeline"
                  : "Not chosen yet"
            }
            tone={unit.schedule_plan || view.ganttRows.length > 0 ? undefined : "attention"}
            // once chosen it is rarely touched again, so it starts folded
            defaultOpen={!unit.schedule_plan && view.ganttRows.length === 0}
          >
            <SchedulePlanPicker
              unitId={unit.id}
              plan={(unit.schedule_plan as "photos_only" | "timeline" | null) ?? null}
              schedulesBuilt={
                unit.quotations.filter((q) => q.include_in_newsletter && q.gantt_schedules).length
              }
              canEdit={canEdit}
            />
          </PaneSection>

          <PaneSection id="nl-details" title="Details and concerns" hint={unit.display_name}>
            <UnitDetailsForm
              unitId={unit.id}
              displayName={unit.display_name}
              clientName={unit.client_name_saved}
              casesClientName={unit.client_name_saved ? null : unit.client_name}
              stageOverride={(unit.stage_override as Stage | null) ?? null}
              // What the stage would be on automatic, so the choice is informed.
              derivedStage={stageForUnit(
                unit.quotations.filter((q) => q.include_in_newsletter).map((q) => q.project_status),
              )}
              concerns={view.concerns}
              concernsAreOverridden={unit.concerns_override !== null}
              // What the sheet says now, so a divergence from the carried-forward
              // text can be pointed out rather than quietly ignored.
              sheetConcerns={areaOfConcernBullets(
                unit.quotations.filter((q) => q.include_in_newsletter).map((q) => q.notes),
              )}
              canEdit={canEdit}
            />
          </PaneSection>

          <PaneSection
            id="nl-clients"
            title="Clients named"
            hint={unit.client_emails ? "Email on file" : "No client email"}
            tone={unit.client_emails ? undefined : "attention"}
          >
            <div className="space-y-2">
              <p className="text-muted-foreground text-xs">
                A unit can have more than one client. Tick the ones to name on the page and set what
                each is called. Your choice is remembered.
              </p>
              {unitClient ? (
                <UnitClientDialog
                  unitId={unitClient.id}
                  unitCode={unitClient.unitCode}
                  clientName={unitClient.clientName ?? unit.client_name}
                  clientEmails={unitClient.clientEmails ?? unit.client_emails}
                />
              ) : null}
              <ClientEditor
                unitId={unit.id}
                rawNames={unit.client_name}
                rawEmails={unit.client_emails}
                storedTitles={(unit.client_titles as Record<string, string> | null) ?? {}}
                storedShown={unit.client_shown}
                canEdit={canEdit}
              />
            </div>
          </PaneSection>

          <PaneSection
            id="nl-quotations"
            title="Quotations"
            hint={`${ticked.length} of ${unit.quotations.length} on the newsletter`}
            tone={ticked.length === 0 ? "attention" : undefined}
          >
            <QuotationTickList quotations={quotations} canEdit={canEdit} />
          </PaneSection>

          {/*
            Under the quotation list on purpose: the sheet's figure is derived
            from exactly those ticks, so the thing it is computed from is
            directly above the choice about whether to use it.
          */}
          <PaneSection
            id="nl-progress"
            title="Progress"
            hint={`${view.progressPercent}%${unit.poc_override !== null ? " (typed)" : ""}`}
          >
            <PocEditor
              unitId={unit.id}
              sheetPercent={view.sheetProgressPercent}
              savedOverride={unit.poc_override}
              canEdit={canEdit}
            />
          </PaneSection>

          {/* Straight under the progress: a mark on the newsletter only (0031). */}
          <PaneSection
            id="nl-hold"
            title="Hold"
            hint={
              unit.hold_reason
                ? "Newsletter on hold"
                : casesOnHold.length > 0
                  ? `${casesOnHold.length} case${casesOnHold.length === 1 ? "" : "s"} on hold`
                  : "Not on hold"
            }
            tone={!unit.hold_reason && casesOnHold.length > 0 ? "attention" : undefined}
          >
            <HoldBox
              unitId={unit.id}
              reason={unit.hold_reason}
              since={unit.hold_since ? formatDate(unit.hold_since) : null}
              casesOnHold={casesOnHold}
              canEdit={canEdit}
            />
          </PaneSection>

          {canEdit && (
            <PaneSection
              id="nl-schedules"
              title="Time schedules"
              hint={`${ticked.filter((q) => q.gantt_schedules).length} of ${ticked.length} built`}
            >
              <div className="space-y-2">
                <p className="text-muted-foreground text-xs">
                  Build the bars once per quotation. They are saved and come back every cycle. A
                  ticked quotation with no bars puts the whole unit on the photo layout.
                  {unit.schedule_plan === "photos_only" &&
                    " Layout is set to Photos only, so the bars are kept but not shown."}
                </p>
                {ticked.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    Tick a quotation above to give it a schedule.
                  </p>
                ) : (
                  ticked.map((quotation) => (
                    <GanttEditor
                      key={quotation.id}
                      quotationId={quotation.id}
                      quoteNumber={quotation.quote_number}
                      scopeOfWork={quotation.scope_of_work}
                      initialRowLabel={quotation.gantt_schedules?.row_label ?? ""}
                      initialActivities={(quotation.gantt_schedules?.gantt_activities ?? [])
                        .slice()
                        .sort((a, b) => a.sort_order - b.sort_order)
                        .map((activity) => ({
                          name: activity.name,
                          startDate: activity.start_date,
                          finishDate: activity.finish_date,
                          tone: activity.tone,
                        }))}
                      plannedStartDate={quotation.planned_start_date}
                      maxContractualDate={quotation.max_contractual_date}
                      hasSchedule={quotation.gantt_schedules !== null}
                      templates={scheduleTemplates}
                      reusable={reusableByScope.get(
                        quotation.scope_of_work.trim().toLocaleLowerCase(),
                      )}
                    />
                  ))
                )}
              </div>
            </PaneSection>
          )}

          <PaneSection
            id="nl-photos"
            title="Photos"
            hint={`${unit.unit_photos.filter((photo) => photo.is_selected).length} in use of ${unit.unit_photos.length}`}
            tone={unit.unit_photos.some((photo) => photo.is_selected) ? undefined : "attention"}
          >
            {/* Only two photos on the photo layout have an arrangement to choose. */}
            {view.ganttRows.length === 0 && view.photos.length === 2 && (
              <PhotoSplitPicker
                unitId={unit.id}
                split={view.photoSplit === "side_by_side" ? "side_by_side" : "stacked"}
                canEdit={canEdit}
              />
            )}
            <PhotoPicker
              unitId={unit.id}
              unitCode={unit.unit_code}
              displayName={unit.display_name}
              canEdit={canEdit}
              // The Gantt layout has room for two along the bottom; without a
              // schedule the photos take the whole right-hand side.
              maxSlots={
                view.ganttRows.length > 0 ? PHOTO_SLOTS_WITH_SCHEDULE : PHOTO_SLOTS_WITHOUT_SCHEDULE
              }
              photos={unit.unit_photos
                .slice()
                .sort(
                  (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
                )
                .map((photo) => ({
                  id: photo.id,
                  url: `/photo/${photo.id}`,
                  description: photo.description,
                  isSelected: photo.is_selected,
                }))}
            />
          </PaneSection>

          <Button variant="outline" size="sm" asChild>
            <Link href="/newsletters/units">Back to all units</Link>
          </Button>
        </aside>

        <section className="min-w-0 space-y-3 pb-10 xl:min-h-0 xl:overflow-y-auto">
          <h2 className="text-sm font-semibold">Newsletter</h2>
          {/* Fitted to the width of this side, so nothing scrolls sideways; the
              zoom buttons give a closer look. The exports are always full size. */}
          <NewsletterExport
            view={view}
            previewScale={0.74}
            fit
            theme={theme}
            editionId={edition?.id}
            unitId={unit.id}
          />

          <div className="space-y-2 border-t pt-3">
            <h2 className="text-sm font-semibold">The email to send</h2>
            <UnitMailPanel
              mail={mail}
              view={view}
              unitId={unit.id}
              unitName={unit.display_name}
              pmName={unit.assigned_pm}
              editionId={edition?.id ?? null}
              sentThisCycle={sentThisCycle}
              history={sendHistoryFrom(sentDates)}
              imageWidthPx={mailSettings.imageWidthPx}
              signature={mailSettings.signature}
              threadMessageId={unit.thread_message_id}
              threadMessageAt={unit.thread_message_at}
              canEdit={canEdit}
            />
          </div>
        </section>
      </div>

      <section className="border-t pt-6">
        <UnitDesignEditor
          unitId={unit.id}
          unitDesign={unitDesign}
          masterOverrides={templates[templateKind]}
          templateKind={templateKind}
          view={view}
          hasOwn={hasOwnDesign(unitDesign)}
          canEdit={canEdit}
        />
      </section>
    </div>
  );
}

/** The list's own address, so "back" returns to the same filtered view. */
function listHref(filters: UnitListFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string" && value) params.set(key, value);
  }
  return params.size > 0 ? `/newsletters/units?${params}` : "/newsletters/units";
}

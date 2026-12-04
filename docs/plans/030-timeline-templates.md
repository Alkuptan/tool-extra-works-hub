# 030 — Timeline templates per product, and one photo on its own

Asked by the owner 2026-12-04: "make the timeline like templates, not from
previous works; for each product a template, with different total durations";
then: two versions for the building products (BUA, Outdoor Room, Unit
Extension, Roof Room), core and shell only and full build; core and shell has
plaster and external painting, no MEP and no insulation; simple templates for
the short products; mobilization 30 days. Also: one photo fills the photo
area, and under a time schedule it takes the width of the two.

## What the data said

92 schedules built in the tool and 7,779 works cases. Mobilization is 30 days
whatever the total (17% of 180, 20% of 150). The other activities keep their
proportions as the total changes. Contractual durations cluster: building
works 120 / 150 / 180, swimming pool 90 to 150, landscape 60 to 120, jetty 90
to 120, architectural modifications 60 to 120, SOG and shutters 45 to 90.

## Design

- Table `schedule_templates` (0036): name, products, durations, mobilization
  days, activities `[{name, share}]`, order. Everyone reads; admin writes;
  `audit_row` trigger, so changes are in the Activity log.
- `src/lib/newsletter/schedule-template.ts`: `buildFromTemplate(template,
start, totalDays)` lays the bars one after another (largest-remainder share
  of the days, so they add up exactly); mobilization at most half of a short
  job. `templatesForScope` puts a quotation's own product first.
- Schedule editor: "Use a template". Templates tab (`/newsletters/templates`)
  with the editor for the admin.
- First set (11): building works full build / core and shell only, swimming
  pool, landscape, jetty, architectural modifications, SOG, shutters, pergola,
  softscape, simple works. The four short ones are a first suggestion, not
  taken from built schedules (there are none): the owner adjusts them.
- Activities run one after another. Real schedules overlap some (MEP beside
  block works); the PM moves a bar after filling when that matters.
- One photo: the timeline layout uses as many columns as photos, up to two
  (page and PowerPoint). The photo layout already gave one photo the whole
  area.

Checked: unit tests for the day sharing and layout; database checks for who
may read and change; in a browser as admin (list, change, add, remove, fill a
schedule at 120 days and save) and as a project manager (reads, no buttons);
one photo in both layouts.

## Added the same day: photos only with a timeline built

Asked: "allow me to change to photos only mode even if a quotation has a
timeline". The unit's existing `schedule_plan` now decides: "photos_only"
empties the Gantt rows in `unitToNewsletterView`, so page, exports and email
follow, and `scheduleStateOf` reports photos only first. The Layout picker
offers the two layouts once a timeline exists. No unit on live was both
photos only and holding a timeline (checked: 59 photos-only units, none), so
no newsletter changes by itself. No database change for this part.

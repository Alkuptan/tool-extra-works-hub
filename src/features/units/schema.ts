import { z } from "zod";

/** Unit fields an admin may type or correct, each with a note. */
export const UNIT_FIELDS = {
  delivery_date: { label: "Contractual delivery date", kind: "date" },
  contract_date: { label: "Contract date", kind: "date" },
  readiness_date: { label: "Readiness date", kind: "date" },
  snag_start_date: { label: "QC snag list start", kind: "date" },
  handover_notice_date: { label: "Handover notice date", kind: "date" },
  handover_date: { label: "Handover date", kind: "date" },
  grace_period: { label: "Grace period", kind: "number" },
  built_up_area: { label: "Built-up area", kind: "number" },
  project: { label: "Project", kind: "text" },
  sales_status: { label: "Sales status", kind: "text" },
  pm_status: { label: "PM status", kind: "text" },
  cr_status: { label: "Client-relations status", kind: "text" },
  status: { label: "Handover status", kind: "text" },
} as const;
export type UnitField = keyof typeof UNIT_FIELDS;

export const updateUnitFieldSchema = z.object({
  unitId: z.guid(),
  field: z.enum(Object.keys(UNIT_FIELDS) as [UnitField, ...UnitField[]]),
  value: z.string().trim().max(500),
  note: z.string().trim().min(3, "A note is required for this change.").max(1000),
});

export const unitFiltersSchema = z.object({
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});

export const UNIT_PAGE_SIZE = 50;

// ---------------------------------------------------------------- unit source imports (thing 16)

export const unitSourceSchema = z.enum(["sales", "handovers", "readiness", "inventory"]);

/** Units sent per request; well inside the 1 MB action limit. */
export const UNIT_IMPORT_CHUNK = 1000;

const unitRow = z.object({ unit: z.string().trim().min(1).max(60) }).catchall(z.string().max(200));

export const beginUnitImportSchema = z.object({
  source: unitSourceSchema,
  fileName: z.string().trim().min(1).max(200),
});

export const stageUnitImportSchema = z.object({
  importId: z.guid(),
  rows: z.array(unitRow).min(1).max(UNIT_IMPORT_CHUNK),
});

export const unitImportIdSchema = z.object({ importId: z.guid() });

export type UnitImportPreview = {
  rows: number;
  units_added: number;
  units_changed: number;
  values_changed: number;
  values_kept: number;
  units_unknown: number;
  changes: { unit: string; field: string; old: string | null; new: string; kept: boolean }[];
  added: string[];
  unknown: string[];
};

/** A unit's client, typed on its page. Blank clears it (the unit follows iGouna again). */
export const setUnitClientSchema = z.object({
  unitId: z.guid(),
  clientName: z.string().trim().max(300),
  clientEmails: z.string().trim().max(1000),
  note: z.string().trim().min(3, "A note is required for this change.").max(1000),
});

/** The filled client template: every changed row, applied together. */
export const setUnitClientsSchema = z.object({
  rows: z
    .array(
      z.object({
        unitCode: z.string().trim().min(1).max(80),
        clientName: z.string().trim().max(300),
        clientEmails: z.string().trim().max(1000),
      }),
    )
    .min(1, "Nothing to change.")
    .max(7000),
  note: z.string().trim().min(3, "A note is required for this upload.").max(1000),
});

/** The uploaded unit dates sheet: every changed unit, applied together. */
const sheetDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "A date in the sheet could not be read.")
  .optional();
export const setUnitDatesSchema = z.object({
  rows: z
    .array(
      z.object({
        unitCode: z.string().trim().min(1).max(80),
        deliveryDate: sheetDate,
        readinessDate: sheetDate,
        handoverDate: sheetDate,
        legacy: z.boolean(),
      }),
    )
    .min(1, "Nothing to change.")
    .max(7000),
  note: z.string().trim().min(3, "A note is required for this upload.").max(1000),
});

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

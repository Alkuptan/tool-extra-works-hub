import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SCHEDULE_INDEX_LABELS, SCHEDULE_TONES, statusTone, type CaseStatus } from "../labels";

const VARIANT: Record<CaseStatus, "default" | "secondary" | "outline" | "destructive"> = {
  unassigned: "destructive",
  not_started: "outline",
  in_progress: "default",
  completed: "secondary",
  hold: "destructive",
  cancelled: "outline",
  void: "outline",
  fees: "secondary",
};

/**
 * A case's status. Completed is green, Hold / Cancelled / VOID black; a
 * running case, when its schedule is given, takes the schedule's colour and
 * names it ("In progress · Behind").
 */
export function StatusBadge({
  status,
  schedule,
}: {
  status: CaseStatus | null;
  schedule?: string | null;
}) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const { tone, label } = statusTone(status, schedule);
  return (
    <Badge variant={tone ? "outline" : VARIANT[status]} className={cn(tone)}>
      {label}
    </Badge>
  );
}

/** A schedule index on its own (contractual, project or Before Delivery status). */
export function ScheduleBadge({ schedule }: { schedule: string | null | undefined }) {
  if (!schedule) return <span className="text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={cn(SCHEDULE_TONES[schedule])}>
      {SCHEDULE_INDEX_LABELS[schedule] ?? schedule}
    </Badge>
  );
}

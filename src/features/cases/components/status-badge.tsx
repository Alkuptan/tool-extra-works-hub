import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS, type CaseStatus } from "../labels";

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

export function StatusBadge({ status }: { status: CaseStatus | null }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return <Badge variant={VARIANT[status]}>{STATUS_LABELS[status]}</Badge>;
}

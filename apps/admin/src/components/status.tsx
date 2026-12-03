import { toast } from "sonner";
import type { Outcome } from "@/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type EventStatus = "draft" | "paired" | "active" | "archived";

const statusLabels: Record<EventStatus, string> = {
  draft: "Draft",
  paired: "Paired",
  active: "Started",
  archived: "Archived",
};

const statusStyles: Record<EventStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  paired: "bg-info/13 text-info",
  active: "bg-primary/12 text-primary-text",
  archived: "bg-muted text-muted-foreground",
};

/** An event's status as a dot, a word and a tint, never color alone. */
export function StatusBadge({ status }: { status: string }) {
  const key = (status in statusLabels ? status : "draft") as EventStatus;
  return (
    <Badge
      className={cn(
        "before:size-[7px] before:rounded-full before:bg-current",
        statusStyles[key],
      )}
    >
      {statusLabels[key]}
    </Badge>
  );
}

/** Shows a mutation's result as a toast. */
export function notify(outcome: Outcome, success: string) {
  if (outcome.ok) toast.success(success);
  else toast.error(outcome.message);
}

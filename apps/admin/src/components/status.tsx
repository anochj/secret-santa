import { toast } from "sonner";
import type { Outcome } from "@/api";
import { cn } from "@/lib/utils";

type EventStatus = "draft" | "paired" | "active" | "archived";

const statusLabels: Record<EventStatus, string> = {
  draft: "Draft",
  paired: "Paired",
  active: "Started",
  archived: "Archived",
};

const dotColors: Record<EventStatus, string> = {
  draft: "bg-[#a3a3a3]",
  paired: "bg-[#60A5FA]",
  active: "bg-[#4ADE80]",
  archived: "bg-[#a3a3a3]",
};

/** An event's status as a coloured dot and a word, never colour alone. */
export function StatusBadge({
  status,
  onDark = false,
  suffix,
}: {
  status: string;
  /** For the black hero: a dark pill with light text. */
  onDark?: boolean;
  /** Extra words after the status, e.g. "ready to start". */
  suffix?: string;
}) {
  const key = (status in statusLabels ? status : "draft") as EventStatus;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold",
        onDark ? "bg-[#1f1f1f] text-[#e5e5e5]" : "bg-secondary text-foreground",
      )}
    >
      <span className={cn("size-[7px] rounded-full", dotColors[key])} />
      {statusLabels[key]}
      {suffix && ` · ${suffix}`}
    </span>
  );
}

/** Shows a mutation's result as a toast. */
export function notify(outcome: Outcome, success: string) {
  if (outcome.ok) toast.success(success);
  else toast.error(outcome.message);
}

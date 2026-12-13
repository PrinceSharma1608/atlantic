import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { formatDate } from "@/lib/utils/date";
import { cn } from "@/lib/utils/cn";
import type { Stage } from "@/types/domain";

export interface StageTimelineProps {
  stages: Stage[];
  orientation?: "horizontal" | "vertical" | "responsive";
  className?: string;
}

const STAGE_STYLES: Record<
  Stage["status"],
  { icon: typeof CheckCircle2; ringClass: string; textClass: string }
> = {
  passed: {
    icon: CheckCircle2,
    ringClass: "bg-success-soft text-success-soft-foreground",
    textClass: "text-foreground",
  },
  scheduled: {
    icon: Clock,
    ringClass: "bg-warning-soft text-warning-soft-foreground",
    textClass: "text-foreground",
  },
  failed: {
    icon: XCircle,
    ringClass: "bg-danger-soft text-danger-soft-foreground",
    textClass: "text-danger",
  },
  pending: {
    icon: Circle,
    ringClass: "bg-surface-muted text-muted-foreground",
    textClass: "text-muted-foreground",
  },
};

/** Horizontal (desktop) and vertical (mobile) round-by-round application stage timeline. */
export function StageTimeline({
  stages,
  orientation = "responsive",
  className,
}: StageTimelineProps) {
  return (
    <ol
      aria-label="Application stages"
      className={cn(
        "flex gap-3",
        orientation === "horizontal" && "flex-row items-start overflow-x-auto",
        orientation === "vertical" && "flex-col",
        orientation === "responsive" && "flex-col md:flex-row md:items-start",
        className,
      )}
    >
      {stages.map((stage, idx) => {
        const style = STAGE_STYLES[stage.status];
        const Icon = style.icon;
        return (
          <li
            key={`${stage.name}-${idx}`}
            className={cn(
              "flex items-start gap-2.5",
              orientation !== "vertical" ? "md:flex-1 md:flex-col md:gap-1.5" : "",
            )}
          >
            <div className="flex items-center gap-2 md:w-full">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-pill",
                  style.ringClass,
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              {idx < stages.length - 1 && orientation !== "vertical" ? (
                <span className="hidden h-0.5 flex-1 rounded-full bg-border md:block" aria-hidden="true" />
              ) : null}
            </div>
            <div className="min-w-0">
              <p className={cn("text-xs font-semibold", style.textClass)}>{stage.name}</p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {stage.scheduledAt ? formatDate(stage.scheduledAt) : stage.status}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

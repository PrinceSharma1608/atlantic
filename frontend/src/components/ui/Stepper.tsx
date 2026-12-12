import { Check } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface StepItem {
  id: string;
  title: string;
  description?: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentStep: number;
  orientation?: "horizontal" | "vertical" | "responsive";
  className?: string;
}

/** Multi-step progress indicator supporting horizontal, vertical, and responsive layouts. */
export function Stepper({
  steps,
  currentStep,
  orientation = "responsive",
  className,
}: StepperProps) {
  const activeIndex = Math.max(0, Math.min(steps.length - 1, currentStep));
  const activeStep = steps[activeIndex];
  const progressPct = Math.round(((activeIndex + 1) / Math.max(1, steps.length)) * 100);

  return (
    <div className={className}>
      {orientation === "responsive" ? (
        <div className="mb-4 space-y-2 md:hidden" aria-label="Progress">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>
              Step {activeIndex + 1} of {steps.length}
            </span>
            <span className="font-semibold text-foreground">{activeStep?.title}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-pill bg-surface-muted">
            <div
              className="h-full rounded-pill bg-primary transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      <ol
        className={cn(
          "gap-4",
          orientation === "horizontal" && "flex items-start justify-between",
          orientation === "vertical" && "flex flex-col",
          orientation === "responsive" && "hidden md:flex md:flex-col",
        )}
      >
        {steps.map((step, idx) => {
          const isDone = idx < activeIndex;
          const isCurrent = idx === activeIndex;
          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "flex items-start gap-3",
                orientation === "horizontal" ? "flex-1 flex-col items-center text-center" : "",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border text-xs font-bold tabular-nums transition-colors",
                  isDone && "border-success bg-success text-success-foreground",
                  isCurrent && "border-primary bg-primary text-primary-foreground",
                  !isDone && !isCurrent && "border-border bg-surface text-muted-foreground",
                )}
              >
                {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : idx + 1}
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    isCurrent ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.title}
                </p>
                {step.description ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">{step.description}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

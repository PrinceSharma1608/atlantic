import { cn } from "@/lib/utils/cn";

export interface LogoProps {
  showWordmark?: boolean;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  wordmarkClassName?: string;
  subtitleClassName?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LogoProps["size"]>, string> = {
  sm: "h-8 w-8",
  md: "h-9 w-9",
  lg: "h-10 w-10",
};

/** Single-source-of-truth MUJ ATLANTIC placeholder SVG mark and wordmark. */
export function Logo({
  showWordmark = true,
  subtitle,
  size = "md",
  wordmarkClassName,
  subtitleClassName,
  className,
}: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn("shrink-0 rounded-sm shadow-sm", SIZE_CLASSES[size])}
      >
        <rect width="40" height="40" rx="10" className="fill-primary" />
        <path
          d="M11 28L18.5 11H21.5L29 28H25.2L20 15.6L14.8 28H11Z"
          className="fill-primary-foreground"
        />
        <path
          d="M14.5 23.5H25.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="text-primary-foreground"
        />
        <circle cx="20" cy="8.5" r="1.75" className="fill-primary-foreground/90" />
      </svg>

      {showWordmark ? (
        <span className="min-w-0 leading-tight">
          <span
            className={cn(
              "block truncate text-sm font-bold tracking-wider uppercase",
              wordmarkClassName,
            )}
          >
            MUJ ATLANTIC
          </span>
          {subtitle ? (
            <span
              className={cn(
                "block truncate text-xs font-normal text-muted-foreground",
                subtitleClassName,
              )}
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

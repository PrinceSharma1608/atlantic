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

/** Single-source-of-truth MUJ ATLANTIC brand mark and wordmark. */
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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/atlantic-icon.png"
        alt=""
        aria-hidden="true"
        className={cn("shrink-0 rounded-sm object-cover shadow-sm", SIZE_CLASSES[size])}
      />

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

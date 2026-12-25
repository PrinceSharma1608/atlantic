import Image from "next/image";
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
  sm: "h-9 w-9",
  md: "h-11 w-11",
  lg: "h-14 w-14",
};

const SIZE_PX: Record<NonNullable<LogoProps["size"]>, number> = {
  sm: 36,
  md: 44,
  lg: 56,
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
  const px = SIZE_PX[size];
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image
        src="/atlantic-icon.webp"
        alt=""
        aria-hidden="true"
        width={px}
        height={px}
        className={cn("shrink-0 object-contain drop-shadow-sm", SIZE_CLASSES[size])}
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

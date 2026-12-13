"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";

export interface FilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  activeFilterCount?: number;
  onClearFilters?: () => void;
  /** Filter controls rendered inline on >= md and inside a bottom sheet on < md. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Responsive filter bar:
 * - Desktop (>= md): inline search + filter controls
 * - Mobile (< md): search + Filters button with active count badge opening a bottom sheet
 */
export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  activeFilterCount = 0,
  onClearFilters,
  children,
  className,
}: FilterBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  return (
    <div className={cn("flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center", className)}>
      <div className="flex flex-1 items-center gap-2">
        <div className="relative min-w-0 flex-1 md:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pr-9 pl-9"
          />
          {searchValue ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {children ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSheetOpen(true)}
            className="shrink-0 md:hidden"
            aria-label={`Filters${activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ""}`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-primary px-1.5 text-[11px] font-bold text-primary-foreground tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </Button>
        ) : null}
      </div>

      {children && isDesktop ? (
        <div className="flex flex-wrap items-center gap-2">
          {children}
          {activeFilterCount > 0 && onClearFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClearFilters}>
              Clear filters ({activeFilterCount})
            </Button>
          ) : null}
        </div>
      ) : null}

      {children && !isDesktop ? (
        <ResponsiveDialog
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title="Filters"
          description="Narrow down the results shown below."
          footer={
            <>
              {activeFilterCount > 0 && onClearFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    onClearFilters();
                    setSheetOpen(false);
                  }}
                >
                  Clear all
                </Button>
              ) : null}
              <Button type="button" onClick={() => setSheetOpen(false)}>
                Show results
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4 py-1">{children}</div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}

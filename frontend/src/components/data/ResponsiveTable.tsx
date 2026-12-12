"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp, staggerContainer } from "@/components/motion/variants";
import { CardListSkeleton, TableSkeleton } from "@/components/feedback/Skeletons";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";

export interface ResponsiveColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  cell: (row: T) => React.ReactNode;
  /** Optional override for mobile card rendering; hides column on mobile if null. */
  mobileLabel?: string | null;
  className?: string;
}

export interface ResponsiveTableProps<T> {
  columns: ResponsiveColumn<T>[];
  data: T[];
  keyExtractor: (row: T) => string | number;
  loading?: boolean;
  emptyState?: React.ReactNode;
  sortKey?: string;
  sortDirection?: "asc" | "desc";
  onSortChange?: (key: string) => void;
  onRowClick?: (row: T) => void;
  renderExpandedRow?: (row: T) => React.ReactNode;
  expandedKeys?: ReadonlySet<string | number>;
  caption?: string;
}

/**
 * Renders a sortable semantic table on >= md and a stacked card list below md
 * from a single column definition.
 */
export function ResponsiveTable<T>({
  columns,
  data,
  keyExtractor,
  loading = false,
  emptyState,
  sortKey,
  sortDirection,
  onSortChange,
  onRowClick,
  renderExpandedRow,
  expandedKeys,
  caption,
}: ResponsiveTableProps<T>) {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  if (loading) {
    return isDesktop ? <TableSkeleton cols={columns.length} /> : <CardListSkeleton />;
  }

  if (data.length === 0) {
    return <>{emptyState ?? null}</>;
  }

  if (!isDesktop) {
    return (
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="space-y-3"
      >
        {data.map((row) => {
          const id = keyExtractor(row);
          const isExpanded = expandedKeys?.has(id) ?? false;
          const cardContent = (
            <div className="space-y-2.5">
              {columns.map((col, idx) => {
                if (col.mobileLabel === null) return null;
                return (
                  <div
                    key={col.key}
                    className={cn(
                      "flex items-baseline justify-between gap-3",
                      idx === 0 ? "border-b border-border pb-2.5" : "",
                    )}
                  >
                    {idx > 0 ? (
                      <span className="text-xs font-medium text-muted-foreground">
                        {col.mobileLabel ?? col.header}
                      </span>
                    ) : null}
                    <div className={cn("min-w-0 text-sm", idx === 0 ? "w-full font-semibold" : "text-right")}>
                      {col.cell(row)}
                    </div>
                  </div>
                );
              })}
              {isExpanded && renderExpandedRow ? (
                <div className="border-t border-border pt-3">{renderExpandedRow(row)}</div>
              ) : null}
            </div>
          );

          return (
            <motion.div
              key={id}
              variants={fadeUp}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              role={onRowClick ? "button" : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={cn(
                "rounded-md border border-border bg-surface p-4 shadow-card",
                onRowClick ? "cursor-pointer active:scale-[0.99]" : "",
              )}
            >
              {cardContent}
            </motion.div>
          );
        })}
      </motion.div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="sticky top-0 z-10 border-b border-border bg-surface-muted/70 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <tr>
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th key={col.key} scope="col" className={cn("px-4 py-3", col.className)}>
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(col.key)}
                        className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground hover:text-foreground"
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDirection === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <motion.tbody
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="divide-y divide-border"
          >
            {data.map((row) => {
              const id = keyExtractor(row);
              const isExpanded = expandedKeys?.has(id) ?? false;
              return (
                <React.Fragment key={id}>
                  <motion.tr
                    variants={fadeUp}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      "transition-colors",
                      onRowClick ? "cursor-pointer hover:bg-surface-muted/60" : "",
                    )}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={cn("px-4 py-3.5 align-middle", col.className)}>
                        {col.cell(row)}
                      </td>
                    ))}
                  </motion.tr>
                  {isExpanded && renderExpandedRow ? (
                    <tr className="bg-surface-muted/35">
                      <td colSpan={columns.length} className="px-4 py-4">
                        {renderExpandedRow(row)}
                      </td>
                    </tr>
                  ) : null}
                </React.Fragment>
              );
            })}
          </motion.tbody>
        </table>
      </div>
    </div>
  );
}

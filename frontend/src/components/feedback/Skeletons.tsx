import { Flyer } from "@/components/feedback/Flyer";
import type { ComponentType } from "react";

// Existing callers can still specify the former placeholders' dimensions.
export const CardListSkeleton: ComponentType<{ rows?: number }> = () => <Flyer />;
export const TableSkeleton: ComponentType<{ rows?: number; cols?: number }> = CardListSkeleton;
export const StatCardSkeleton = CardListSkeleton;

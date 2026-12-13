"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import { create } from "zustand";
import { spring } from "@/components/motion/variants";
import { cn } from "@/lib/utils/cn";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  requestId?: string;
  variant: ToastVariant;
  durationMs?: number;
}

interface ToastStore {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, "id">) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (toast) => {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id }],
    }));

    const duration = toast.durationMs ?? 5000;
    if (duration > 0 && typeof window !== "undefined") {
      window.setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, duration);
    }

    return id;
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  clear: () => set({ toasts: [] }),
}));

/** Imperative toast helper for mutations and API feedback. */
export const toast = {
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, variant: "success" }),
  error: (title: string, options?: { description?: string; requestId?: string }) =>
    useToastStore.getState().push({
      title,
      description: options?.description,
      requestId: options?.requestId,
      variant: "error",
      durationMs: 7000,
    }),
  warning: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, variant: "warning" }),
  info: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, variant: "info" }),
};

const variantStyles: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; container: string; iconClass: string }
> = {
  success: {
    icon: CheckCircle2,
    container: "border-success/30 bg-surface",
    iconClass: "text-success",
  },
  error: {
    icon: AlertCircle,
    container: "border-danger/35 bg-surface",
    iconClass: "text-danger",
  },
  warning: {
    icon: AlertTriangle,
    container: "border-warning/35 bg-surface",
    iconClass: "text-warning",
  },
  info: {
    icon: Info,
    container: "border-info/35 bg-surface",
    iconClass: "text-info",
  },
};

/** Global toast viewport: top-right on desktop, top safe-area-aware on mobile. */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 flex flex-col gap-2 md:inset-x-auto md:top-5 md:right-5 md:w-full md:max-w-sm"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const style = variantStyles[item.variant];
          const Icon = style.icon;
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: spring }}
              exit={{ opacity: 0, y: -8, scale: 0.97, transition: { duration: 0.16 } }}
              role="status"
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-md border p-3.5 shadow-elevated",
                style.container,
              )}
            >
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", style.iconClass)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                ) : null}
                {item.requestId ? (
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    Ref: {item.requestId}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="-m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
